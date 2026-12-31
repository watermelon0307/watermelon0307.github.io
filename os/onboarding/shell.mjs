// Runs in the signed-in shell, never in a role or chat adapter.
import {
  read,
  write,
  preferences,
  prefsKey,
  registry,
  progress,
  version,
  changesSince,
  languages,
  status,
} from './engine.mjs'
import { settleEase } from './spring.mjs'
const seenKey = 'warmth.local.guide.seen'
const handoff = 'warmth.intro.guide.transfer'
const frame = () => document.querySelector('.wos-win.top.ready iframe')
const activeDoc = () => frame()?.contentDocument
const os = () => window.WarmthOS
const current = () => os()?.current
const url = (file) => new URL(file, import.meta.url)
const guide = (hash) => os().nav(new URL('../Onboarding.dc.html#' + hash, import.meta.url).href, {})
const sources = new Map()
async function local(file) {
  if (!sources.has(file))
    sources.set(
      file,
      fetch(url(file + '.json'))
        .then((res) => {
          if (!res.ok) throw Error(file)
          return res.json()
        })
        .catch((error) => {
          sources.delete(file)
          throw error
        }),
    )
  return sources.get(file)
}
function seen() {
  try {
    return JSON.parse(read(seenKey)) || {}
  } catch {
    return {}
  }
}
let run = null,
  dispose = () => {},
  ticket = 0,
  pending = '',
  last = ''
function hide() {
  dispose()
  dispose = () => {}
  document.getElementById('warmth-guide-tip')?.remove()
}
function visible(node) {
  return (
    node.getClientRects().length > 0 &&
    node.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false &&
    getComputedStyle(node).visibility === 'visible'
  )
}
function busy() {
  const doc = activeDoc()
  return (
    !doc?.body ||
    document.hidden ||
    !os()?.visible ||
    window.YWTutorial?.running ||
    document.querySelector('#ywlock,.yid-gate,#ywn,.wos-opening.front,.wos-beta,#wos-splash,.wos-call') ||
    [...doc.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden]),.vp-ov')].some(
      visible,
    ) ||
    doc.activeElement?.matches('input,textarea,[contenteditable=true]')
  )
}
const noMotion = (prefs) =>
  prefs.reduce ||
  read('warmth.lowpower') === '1' ||
  window.WarmthFluid?.policy.motion === false ||
  matchMedia('(prefers-reduced-motion:reduce)').matches
function move(prefs, node, keys, duration = 300) {
  if (noMotion(prefs)) return
  node.animate?.(keys, { duration, easing: settleEase })
}
function passive(id, strings, prefs, log) {
  const doc = activeDoc()
  if (!id || !prefs.hints || seen()[id] || log.done(id) || busy() || run || !strings[id]) return
  if (current() === 'Create' && !doc.querySelector('[data-act="quick"]')) return
  if (current() === 'Memory' && doc.querySelector('#msheet:not([hidden]),#mview[aria-busy=true]')) return
  if (current() === 'Main' && !doc.querySelector('[data-wx-tab="hub"],[data-wos-tab="hub"]')) return
  write(seenKey, JSON.stringify({ ...seen(), [id]: Date.now() }))
  const notice = document.createElement('div')
  notice.id = 'warmth-guide-tip'
  notice.setAttribute('role', 'status')
  notice.style.cssText =
    'position:fixed;z-index:2147480;top:calc(env(safe-area-inset-top) + 65px);left:50%;transform:translateX(-50%);width:max-content;max-width:min(88vw,400px);border-radius:20px;display:flex;align-items:center;background:#29283ff2;color:white;box-shadow:0 8px 32px #17112628;padding:4px 6px 4px 16px;font:14px/1.6 system-ui'
  const link = document.createElement('button'),
    close = document.createElement('button')
  link.textContent = strings[id + '.info']
  link.onclick = () => {
    hide()
    guide(id)
  }
  close.textContent = '×'
  close.ariaLabel = strings.close
  close.onclick = hide
  for (const btn of [link, close])
    btn.style.cssText =
      'color:inherit;background:none;border:0;min-height:44px;min-width:44px;cursor:pointer;font:inherit;text-align:left'
  close.style.textAlign = 'center'
  notice.append(link, close)
  document.body.append(notice)
  move(
    prefs,
    notice,
    [
      { opacity: 0, translate: '0 -8px' },
      { opacity: 1, translate: '0 0' },
    ],
    240,
  )
  const timer = setTimeout(hide, 6500)
  doc.addEventListener('pointerdown', hide, true)
  doc.addEventListener('focusin', hide, true)
  dispose = () => {
    clearTimeout(timer)
    doc.removeEventListener('pointerdown', hide, true)
    doc.removeEventListener('focusin', hide, true)
  }
}
async function context() {
  const lang = read('warmth.lang') || window.WarmthI18n?.lang?.()
  const [script, strings] = await Promise.all([
    local('scripts'),
    local(Object.hasOwn(languages, lang) ? lang : 'zh-Hant'),
  ])
  const book = registry(script),
    prefs = preferences()
  return { book, prefs, strings, log: progress(book, prefs, () => {}) }
}
function takeHandoff({ book, prefs, log }) {
  let data
  try {
    data = JSON.parse(sessionStorage.getItem(handoff))
    sessionStorage.removeItem(handoff)
  } catch {
    return
  }
  if (!Array.isArray(data?.ids) || !Number.isFinite(data.at) || Math.abs(Date.now() - data.at) > 3600000) return
  if (!read(prefsKey)) {
    prefs.hints = data.hints === true
    prefs.reduce = data.reduce === true
    prefs.wall = data.wall === 'plain' ? 'plain' : 'soft'
    write(prefsKey, JSON.stringify(prefs))
  }
  for (const id of book.ids) if (data.ids.includes(id)) log.mark(id)
  // Resolve the route from the shipped dictionary, never from a URL in storage.
  if (!Object.hasOwn(book.items, data.target)) return
  const app = book.items[data.target].app
  if (app === 'GuideCenter') return guide('center')
  if (app === 'Home') return
  const [name, hash] = app.split('#')
  return os().nav(name + '.html' + (hash ? '#' + hash : ''), {})
}
const watched = new WeakSet()
function watchHome(doc) {
  if (watched.has(doc)) return
  watched.add(doc)
  doc.addEventListener('wos:edit-entered', async () => {
    if (current() !== 'Home' || doc !== activeDoc()) return
    const ctx = await context()
    if (doc !== activeDoc()) return
    ctx.log.mark('desk.edit')
    hide()
    // Home displays its own single-use hint beside the active gesture.
  })
  doc.addEventListener('wos:folder-created', async () => {
    if (current() !== 'Home' || doc !== activeDoc()) return
    hide()
    const ctx = await context()
    ctx.log.mark('desk.folder')
  })
}
export async function visit(page) {
  if (page !== current() || !frame()) return
  if (run) return run.locate()
  if (last === page || pending === page) return
  const stamp = ++ticket
  pending = page
  try {
    const ctx = await context()
    if (stamp !== ticket || page !== current() || run) return
    const { log, prefs, strings } = ctx
    if (page === 'Home') watchHome(activeDoc())
    const timer = setTimeout(() => {
      pending = ''
      if (stamp !== ticket || page !== current() || run || busy()) return
      last = page
      if (page === 'Home') {
        if (takeHandoff(ctx)) return
        if (prefs.updates && changesSince(log.state.seenVersion).length && seen().update !== version) {
          write(seenKey, JSON.stringify({ ...seen(), update: version }))
          return guide('update')
        }
      }
      let key = page === 'Settings' && frame().src.includes('#device') ? 'backup.export' : ctx.book.scenes[page]
      if (page === 'Chizu') {
        const route = new URL(frame().src).hash.slice(2).split('?')[0]
        key = Object.entries(ctx.book.items).find(
          ([id, item]) => id.startsWith('life.') && item.app === 'Chizu#/' + route,
        )?.[0]
      }
      if (page === 'Home' && (seen()['desk.menu'] || activeDoc()?.querySelector('#hmroot[data-edit]'))) return
      passive(key, strings, prefs, log)
    }, 1000)
    dispose = () => {
      clearTimeout(timer)
      pending = ''
    }
  } catch {
    pending = ''
  }
}
function changed() {
  if (last !== current() || run || document.hidden) {
    hide()
    last = ''
    pending = ''
    ticket++
  }
  if (run) run.locate()
}
window.addEventListener('wos:front', changed)
document.addEventListener('visibilitychange', changed)
window.addEventListener('pagehide', () => {
  hide()
  run?.stop()
})

// Highlight the real, scaled OS controls. The shadow is drawn around a hole
// with pointer-events disabled so it never proxies or replays a user's click.
export async function launch(resume = false) {
  const { strings, log, prefs } = await context()
  if (current() !== 'Onboarding' || run) return
  hide()
  const checkpoint = resume && log.state.current?.id === 'live' ? log.state.current.step : 0
  const steps = [
    ['Home', '[data-app="chat"],a[href="Main.dc.html"]', 'openChat'],
    ['Main', '[data-wx-tab="hub"],[data-wos-tab="hub"]', 'tapRole'],
    ['Main', '[data-a="create"]', 'openCreate'],
  ]
  const box = document.createElement('div'),
    ring = document.createElement('div'),
    tip = document.createElement('section')
  box.hidden = true
  box.id = 'warmth-live-guide'
  box.style.cssText = 'position:fixed;inset:0;z-index:2147480;pointer-events:none'
  ring.style.cssText =
    'position:absolute;transform-origin:0 0;border-radius:22px;outline:1.5px solid #fffd;box-shadow:0 0 0 200vmax #14142c8f,0 0 16px #fff8;'
  tip.style.cssText =
    'position:absolute;width:min(330px,calc(100vw - 32px));padding:18px 20px 10px;border-radius:22px;font:15px/1.6 system-ui;color:#29283f;background:#f9f8ff;box-shadow:0 10px 35px #1c17412a;pointer-events:auto'
  const dark =
    window.WarmthI18n?.dark === true ||
    ['night', 'deep', 'graphite', 'darkroom'].includes(read('warmth.ui.tone')) ||
    (!read('warmth.ui.tone') && matchMedia('(prefers-color-scheme:dark)').matches)
  if (dark) {
    tip.style.color = '#f9f6ff'
    tip.style.background = '#302d44'
  }
  let previousTarget, previousStep, previousTip, motionHost
  const timers = new Set()
  function later(ms, task) {
    const id = setTimeout(() => {
      timers.delete(id)
      if (run?.stop === stop) task()
    }, ms)
    timers.add(id)
  }
  function glide(old, node) {
    const r = node.getBoundingClientRect()
    const from = old
      ? 'translate(' +
        (old.x - r.x) +
        'px,' +
        (old.y - r.y) +
        'px) scale(' +
        old.width / r.width +
        ',' +
        old.height / r.height +
        ')'
      : 'translateY(6px)'
    if (r.width && r.height)
      move(prefs, node, [
        { transform: from, opacity: old ? 1 : 0 },
        { transform: 'none', opacity: 1 },
      ])
    return r
  }
  tip.style.transformOrigin = '0 0'
  tip.setAttribute('role', 'status')
  const title = document.createElement('strong'),
    text = document.createElement('div')
  tip.append(title, text)
  box.append(ring, tip)
  let step = checkpoint,
    expires,
    raf,
    doc,
    observer,
    resize,
    started = false,
    retries = 0,
    retry
  function control(label, click) {
    const btn = document.createElement('button')
    btn.textContent = strings[label]
    btn.style.cssText =
      'cursor:pointer;min-height:44px;min-width:44px;background:none;border:0;padding:8px 12px 8px 0;color:#6553ae;font:inherit'
    if (dark) btn.style.color = '#cfb9ff'
    btn.onclick = click
    tip.append(btn)
    return btn
  }
  const create = control('create', () => os().nav('Create.html', {}))
  const fallback = control('sandbox', () => {
    stop()
    guide('role.center')
  })
  control('pause', () => {
    log.track('live', step, status.pause)
    stop()
    guide('center')
  })
  control('skip', () => {
    log.track('live', step, status.skip)
    stop()
  })
  function stop() {
    if (run?.stop !== stop) return
    for (const id of timers) clearTimeout(id)
    timers.clear()
    motionHost?.removeEventListener('transitionend', locate)
    clearTimeout(expires)
    clearTimeout(retry)
    cancelAnimationFrame(raf)
    doc?.removeEventListener('scroll', locate, true)
    doc?.removeEventListener('click', clicked, true)
    observer?.disconnect()
    resize?.disconnect()
    window.removeEventListener('resize', locate)
    box.remove()
    run = null
  }
  function clicked(e) {
    if (!e.target.closest(steps[step][1])) return
    const before = step
    later(80, () => {
      if (step !== before) return
      if (
        before === 1 &&
        doc.querySelector('[data-wos-tab="hub"][aria-current="page"],[data-wx-tab="hub"][aria-current="page"]')
      ) {
        log.mark('role.center')
        step = 2
        log.track('live', step)
      }
      locate()
    })
  }
  function locate() {
    if (run?.stop === stop && raf == null) raf = requestAnimationFrame(paint)
  }
  function paint() {
    raf = null
    if (run?.stop !== stop) return
    const f = frame(),
      page = current()
    if (!started && page === 'Onboarding') return
    if (page === 'Home' || (page === 'Main' && checkpoint)) started = true
    if (!started) return
    if (page === 'Create' && step === 2 && f) {
      log.mark('role.add')
      log.track('live', step, status.done)
      last = 'Create'
      stop()
      return
    }
    if (!['Home', 'Main', 'Create'].includes(page) || document.hidden || window.YWTutorial?.running) {
      stop()
      return
    }
    if (!f || !activeDoc()?.body || busy()) {
      box.hidden = true
      clearTimeout(retry)
      if (retries++ < 20) retry = setTimeout(locate, 250)
      return
    }
    clearTimeout(retry)
    retries = 0
    box.hidden = false
    if (page === 'Main' && step === 0) {
      step = 1
      log.mark('desk.open')
      log.track('live', step)
    }
    if (page === 'Home' && step > 0) {
      step = 0
      log.track('live', step)
    }
    if (
      page === 'Main' &&
      step === 2 &&
      !activeDoc().querySelector(
        '[data-wos-tab="hub"][aria-current="page"],[data-wx-tab="hub"][aria-current="page"]',
      )
    ) {
      step = 1
      log.track('live', step)
    }
    if (doc !== activeDoc()) {
      doc?.removeEventListener('scroll', locate, true)
      doc?.removeEventListener('click', clicked, true)
      doc = activeDoc()
      doc.addEventListener('click', clicked, true)
      observer?.disconnect()
      resize?.disconnect()
      observer = new MutationObserver(locate)
      observer.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-current'],
      })
      resize = new ResizeObserver(locate)
      resize.observe(f)
      motionHost?.removeEventListener('transitionend', locate)
      motionHost = f.parentNode
      motionHost.addEventListener('transitionend', locate, { once: true })
      doc.addEventListener('scroll', locate, { passive: true, capture: true })
    }
    const [, selector, label] = steps[step]
    const outer = f.getBoundingClientRect(),
      sx = outer.width / f.offsetWidth,
      sy = outer.height / f.offsetHeight
    const target = [...doc.querySelectorAll(selector)].find((node) => {
      if (!visible(node)) return false
      const r = node.getBoundingClientRect()
      if (!node.contains(doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) return false
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -1 &&
        r.right <= f.offsetWidth + 1 &&
        r.top >= -1 &&
        r.bottom <= f.offsetHeight + 1
      )
    })
    // Scrolling, badge updates and frame transitions change geometry,
    // but usually not the live region. Keep its text nodes in place.
    const heading = strings.guide + ' · ' + (step + 1) + ' / 3'
    if (title.textContent !== heading) title.textContent = heading
    // Some character-center layouts keep creation below a long list.
    // Offer the same real Create route without scrolling through private cards.
    const shortcut =
      step === 2 &&
      !target &&
      doc.querySelector('[data-wos-tab="hub"][aria-current="page"],[data-wx-tab="hub"][aria-current="page"]')
    const message = strings[target || shortcut ? label : 'missing']
    if (text.textContent !== message) text.textContent = message
    if (create.hidden !== !shortcut) create.hidden = !shortcut
    const hideRing = !target || !prefs.spot
    if (ring.hidden !== hideRing) ring.hidden = hideRing
    const guided = !!(target || shortcut)
    if (fallback.hidden !== guided) fallback.hidden = guided
    if (!target) {
      tip.style.left = (innerWidth - tip.offsetWidth) / 2 + 'px'
      tip.style.top = shortcut ? '32%' : '16px'
      if (previousStep !== step) {
        previousTip = glide(previousTip, tip)
        previousStep = step
        previousTarget = null
      }
      return
    }
    const r = target.getBoundingClientRect()
    const x = outer.left + r.left * sx - 10,
      y = outer.top + r.top * sy - 10,
      w = r.width * sx + 20,
      h = r.height * sy + 20
    Object.assign(ring.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' })
    tip.style.left =
      Math.max(12, Math.min(innerWidth - tip.offsetWidth - 12, x + (w - tip.offsetWidth) / 2)) + 'px'
    const above = y - tip.offsetHeight - 16
    const canFitRight = x + w + tip.offsetWidth + 24 <= innerWidth
    const canFitLeft = x > tip.offsetWidth + 24
    const side = above < 10 && y + h + tip.offsetHeight + 26 > innerHeight && (canFitRight || canFitLeft)
    if (side) tip.style.left = (canFitRight ? x + w + 14 : x - tip.offsetWidth - 14) + 'px'
    const preferred = side ? y + (h - tip.offsetHeight) / 2 : above >= 10 ? above : y + h + 16
    tip.style.top = Math.max(10, Math.min(innerHeight - tip.offsetHeight - 10, preferred)) + 'px'
    if (previousStep !== step || !previousTarget) {
      previousTip = glide(previousTip, tip)
      if (prefs.spot) glide(previousTarget, ring)
      previousStep = step
    }
    previousTarget = { x, y, width: w, height: h }
  }
  run = { stop, locate }
  document.body.append(box)
  window.addEventListener('resize', locate)
  log.track('live', step)
  if (checkpoint) os().nav('Main.dc.html', {})
  else os().home()
  for (const ms of [280, 550, 950, 1600]) later(ms, locate)
  expires = setTimeout(stop, 180000)
}

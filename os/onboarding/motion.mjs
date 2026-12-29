// Animation state is transient. The lesson cursor is committed by the
// controller on release, never by a timeout or a transitionend event.
import { spring, settleEase as ease, activeEase } from './spring.mjs'
document.documentElement.style.setProperty('--ease-out', ease)
document.documentElement.style.setProperty('--ease-spring', activeEase)
const system = matchMedia('(prefers-reduced-motion: reduce)')
export const reduced = () => system.matches || document.documentElement.classList.contains('reduce')
export const lite = () => document.documentElement.classList.contains('lite')
const animations = new Set()
export function stopAnimations() {
  for (const animation of animations) animation.cancel()
}
system.addEventListener('change', () => {
  if (system.matches) stopAnimations()
})
export function animate(node, keys, duration, options = {}) {
  if (!node?.animate || reduced()) return
  const a = node.animate(keys, { duration, easing: ease, ...options })
  animations.add(a)
  const clear = () => animations.delete(a)
  a.finished.then(clear, clear)
  return a
}

export function launchLogo(root) {
  if (reduced()) return
  const logo = root.querySelector('.brand')
  // Keep the interactive first step in place. Its Send target must never
  // have to wait for the decorative logo to cross the stage.
  const mini = !!root.querySelector('.mini-stage')
  const opening = []
  const play = (...args) => {
    const track = animate(...args)
    if (track) opening.push(track)
  }
  let atCenter
  if (!mini) {
    const bounds = logo.getBoundingClientRect()
    const x = (innerWidth - bounds.width) / 2 - bounds.left
    const y = (innerHeight - bounds.height) / 2 - bounds.top
    const scale = innerWidth < 500 ? 1.55 : 1.8
    atCenter = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + scale + ')'
  }
  const blur = lite() ? 'none' : 'blur(12px)'
  play(
    logo,
    mini ? [
      { transform: 'translateY(-6px) scale(.9)', opacity: 0.4 },
      { transform: 'scale(1.045)', opacity: 1, offset: 0.32 },
      { transform: 'none', opacity: 1 },
    ] : [
      { transform: atCenter, opacity: 0, filter: blur, offset: 0 },
      { transform: atCenter, opacity: 1, filter: 'blur(0)', offset: 0.41 },
      { transform: atCenter, opacity: 1, filter: 'blur(0)', offset: 0.55, easing: ease },
      { transform: 'none', opacity: 1, filter: 'blur(0)' },
    ],
    800,
    { easing: 'cubic-bezier(.28,.05,.5,1)' },
  )
  const glow = document.querySelector('.launch-glow')
  play(
    glow,
    [
      { opacity: 0, transform: 'scale(.22)' },
      { opacity: mini ? 0.32 : 0.84, offset: 0.42 },
      { opacity: 0, transform: 'scale(1.45)' },
    ],
    800,
  )
  for (const [index, el] of [
    ...root.querySelectorAll('header .cluster,.hero .orbit,.hero .copy,.hero .actions,.mini-stage,.mini-foot'),
  ].entries()) {
    play(
      el,
      [
        { opacity: mini ? 0.45 : 0, transform: mini ? 'none' : 'translateY(12px) scale(.98)' },
        { opacity: 1, transform: 'none' },
      ],
      320,
      { delay: mini ? index * 18 : 400 + index * 46, fill: 'backwards' },
    )
  }

  // Do not consume the input or stop unrelated reply / page animations.
  if (!opening.length) return
  const events = ['pointerdown', 'keydown', 'wheel', 'visibilitychange']
  const clear = () => {
    for (const type of events) document.removeEventListener(type, finish, true)
  }
  const finish = () => {
    clear()
    for (const track of opening) track.cancel()
  }
  for (const type of events) document.addEventListener(type, finish, { capture: true, passive: true })
  Promise.allSettled(opening.map((track) => track.finished)).then(clear)
}
export function openSheet(sheet) {
  animate(
    sheet,
    [
      { transform: 'translate3d(0,55px,0) scale(.965)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    400,
    { easing: activeEase },
  )
}
export function stagger(root) {
  if (lite() || reduced()) return
  const candidates = root.querySelectorAll('.stack>*,.wizard>*,.replies:not(.instant)>.suggestions>button')
  for (const [i, el] of [...candidates].slice(0, 10).entries()) {
    animate(
      el,
      [
        { transform: 'translateY(13px) scale(.99)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      360,
      { delay: i * 38, fill: 'backwards' },
    )
  }
}
function retire(old, transform) {
  if (!old || reduced()) return
  old.inert = true
  old.setAttribute('aria-hidden', 'true')
  old.classList.add('departing')
  old.querySelectorAll('[id],[data-do],[data-target]').forEach((n) => {
    n.removeAttribute('id')
    n.removeAttribute('data-do')
    n.removeAttribute('data-target')
  })
  document.body.append(old)
  const anim = animate(
    old,
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform },
    ],
    210,
  )
  if (anim)
    anim.finished.then(
      () => old.remove(),
      () => old.remove(),
    )
  else old.remove()
}
export function pageTransition(root, old, dir) {
  if (!dir || reduced()) return
  const next = root.firstElementChild
  retire(old, 'translateX(' + -dir * 22 + 'px) scale(.982)')
  animate(
    next,
    [
      { opacity: 0, transform: 'translateX(' + dir * 24 + 'px) scale(.98)' },
      { opacity: 1, transform: 'none' },
    ],
    320,
  )
  stagger(next)
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
// Retain the current screen and adjacent content, including the previous
// position when a second gesture takes over a still-settling page.
export function makeDeck({ root, ids, index, draw, commit }) {
  const stage = root.querySelector('.slides'),
    bar = root.querySelector('.rail i')
  const dots = [...root.querySelectorAll('.dot i')]
  const slides = new Map(),
    weights = []
  const controller = new AbortController()
  let logical = index,
    visual = index,
    raf = 0,
    drag = null,
    suppress = false
  const last = ids.length - 1
  const on = (event, fn) => root.addEventListener(event, fn, { signal: controller.signal })
  function add(i) {
    if (i < 0 || i > last || slides.has(i)) return
    const node = document.createElement('article')
    node.className = 'intro slide'
    node.style.visibility = 'hidden'
    node.innerHTML = draw(ids[i])
    node.setAttribute('aria-hidden', String(i !== logical))
    node.inert = i !== logical
    stage.append(node)
    slides.set(i, node)
  }
  function preload() {
    for (const [key, node] of slides) {
      if (Math.abs(key - logical) > 1) {
        node.remove()
        slides.delete(key)
      }
    }
    add(logical - 1)
    add(logical)
    add(logical + 1)
  }
  function frame(value) {
    visual = value
    const pos = clamp(value, 0, last)
    bar.style.transform = 'scaleX(' + (pos + 1) / ids.length + ')'
    dots.forEach((dot, i) => {
      const weight = clamp(1 - Math.abs(i - pos), 0, 1)
      if (weights[i] === weight) return
      weights[i] = weight
      dot.style.transform = 'scaleX(' + (1 + weight * 1.65) + ')'
      dot.style.opacity = 0.38 + 0.62 * weight
    })
    for (const [key, node] of slides) {
      const distance = key - value,
        abs = Math.abs(distance)
      const fade = Math.max(0, 1 - abs * 1.08)
      node.style.visibility = fade ? 'visible' : 'hidden'
      node.style.opacity = fade
      node.style.transform = reduced()
        ? 'none'
        : 'translate3d(' + distance * 78 + '%,0,0) scale(' + (1 - Math.min(abs, 1) * 0.035) + ')'
    }
  }
  function rest(to) {
    preload()
    frame(to)
    stage.removeAttribute('aria-busy')
  }
  function settle(to, duration = 320) {
    cancelAnimationFrame(raf)
    const start = performance.now(),
      from = visual
    if (reduced() || Math.abs(to - from) < 0.002) {
      rest(to)
      return
    }
    function tick(now) {
      const f = reduced() ? 1 : clamp((now - start) / duration, 0, 1)
      const v = spring(f, 0, 0.95)
      frame(from + (to - from) * v)
      if (f < 1) raf = requestAnimationFrame(tick)
      else rest(to)
    }
    raf = requestAnimationFrame(tick)
  }
  function move(to) {
    drag = null
    stage.setAttribute('aria-busy', 'true')
    const prev = logical
    logical = to
    add(to)
    for (const [i, node] of slides) {
      node.setAttribute('aria-hidden', String(i !== logical))
      node.inert = i !== logical
    }
    const dest = slides.get(to)
    if (!reduced() && Math.abs(prev - to) > 1) {
      // A direct dot selection crosses only the two chosen pages. The
      // numeric rail and capsules still travel the whole distance.
      cancelAnimationFrame(raf)
      const before = slides.get(prev)
      const origin = visual,
        delta = to - origin,
        start = performance.now()
      const jump = (now) => {
        const f = reduced() ? 1 : clamp((now - start) / 320, 0, 1)
        const v = spring(f, 0, 0.95)
        frame(origin + delta * v)
        for (const [i, node] of slides) node.style.visibility = i === prev || i === to ? 'visible' : 'hidden'
        before.style.opacity = 1 - v
        before.style.transform = 'translateX(' + -Math.sign(delta) * v * 22 + '%)'
        dest.style.opacity = v
        dest.style.transform = 'translateX(' + Math.sign(delta) * (1 - v) * 22 + '%)'
        if (f < 1) raf = requestAnimationFrame(jump)
        else rest(to)
      }
      raf = requestAnimationFrame(jump)
    } else settle(to)
    // If the reader has already exposed the heading while swiping,
    // fading it in again on release would make the text blink.
    if (lite() || Math.abs(to - visual) < 0.93) return
    animate(
      dest.querySelector('h1'),
      [
        { transform: 'translateY(12px)', opacity: 0, filter: 'blur(5px)' },
        { transform: 'none', opacity: 1, filter: 'blur(0)' },
      ],
      280,
    )
    animate(
      dest.querySelector('p'),
      [
        { transform: 'translateY(7px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      280,
      { delay: 70, fill: 'backwards' },
    )
  }
  on('pointerdown', (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      !e.target.closest('.reader') ||
      e.target.closest('button,input,select,textarea')
    )
      return
    suppress = false
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      last: e.clientX,
      time: e.timeStamp,
      speed: 0,
      width: Math.max(stage.clientWidth, 220),
    }
  })
  on('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.started) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return
      if (Math.abs(dy) > Math.abs(dx)) {
        drag = null
        return
      }
      drag.started = true
      stage.setAttribute('aria-busy', 'true')
      cancelAnimationFrame(raf)
      if (Math.abs(visual - logical) > 1) visual = logical
      drag.origin = visual
      preload()
      root.setPointerCapture?.(e.pointerId)
      root.classList.add('dragging')
    }
    const x = drag.origin - dx / drag.width
    const edge = x < 0 ? 0 : last
    const v =
      x < 0 || x > last ? edge + Math.sign(x - edge) * 0.23 * (1 - Math.exp(-Math.abs(x - edge) * 2)) : x
    drag.speed = 0.4 * drag.speed + (0.6 * (e.clientX - drag.last)) / Math.max(1, e.timeStamp - drag.time)
    drag.time = e.timeStamp
    drag.last = e.clientX
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(() => frame(clamp(v, logical - 1, logical + 1)))
  })
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return
    const d = drag
    drag = null
    if (!d.started) return
    root.classList.remove('dragging')
    cancelAnimationFrame(raf)
    const dx = e.clientX - d.x
    const fling = e.timeStamp - d.time < 96 && Math.abs(d.speed) > 0.42 && Math.abs(dx) > 17
    const goal = clamp(
      logical + (fling ? -Math.sign(d.speed) : Math.abs(dx) > d.width * 0.21 ? -Math.sign(dx) : 0),
      0,
      last,
    )
    suppress = true
    if (e.type === 'pointerup' && goal !== logical) commit(goal > logical ? 'next' : 'prev')
    else settle(logical, 280)
  }
  on('pointerup', release)
  on('pointercancel', release)
  // Touch starts with implicit capture on the touched child. Its loss
  // bubbles here when capture transfers to the stage, mid-gesture.
  on('lostpointercapture', (e) => {
    if (e.target === root) release(e)
  })
  root.addEventListener(
    'click',
    (e) => {
      if (suppress) {
        suppress = false
        if (e.target === root) e.stopImmediatePropagation()
      }
    },
    { capture: true, signal: controller.signal },
  )
  preload()
  frame(logical)
  return {
    move,
    destroy() {
      cancelAnimationFrame(raf)
      controller.abort()
      root.classList.remove('dragging')
    },
  }
}

// One short, interruptible reveal of a reply that already exists locally.
// The transcript is committed before this decoration starts.
export function replyMotion({ list, source, mine, reply, reveal, instant }) {
  const reduce = instant || reduced() || !mine || !reply
  const dest = Math.max(0, list.scrollHeight - list.clientHeight)
  if (reduce) {
    list.scrollTop = dest
    return () => {}
  }
  const previous = list.scrollTop
  const rect = mine.getBoundingClientRect()
  const viewport = list.getBoundingClientRect()
  const top = Math.max(viewport.top, rect.top + previous - dest)
  // Move a decorative copy outside the scrolling container. Clipping the
  // actual message during its approach cuts off the start of the gesture.
  const ghost = mine.cloneNode(true)
  ghost.removeAttribute('data-do')
  ghost.inert = true
  ghost.setAttribute('aria-hidden', 'true')
  ghost.classList.add('reply-flight')
  Object.assign(ghost.style, { left: rect.left + 'px', top: top + 'px', width: rect.width + 'px' })
  document.body.append(ghost)
  mine.style.opacity = '0'
  const dots = document.createElement('button')
  dots.className = 'typing'
  dots.type = 'button'
  dots.setAttribute('aria-label', reveal.textContent)
  dots.innerHTML = '<i></i><i></i><i></i>'
  reply.firstElementChild.after(dots)
  const body = reply.querySelector('.bubble')
  body.style.visibility = 'hidden'
  reveal.hidden = false
  let finished = false,
    interrupted = false,
    timer,
    scroll
  const start = performance.now()
  const flight = animate(
    ghost,
    [
      {
        opacity: 0.5,
        transform: destination({ left: rect.left, top, width: rect.width, height: rect.height }, source),
        borderRadius: '22px',
      },
      { opacity: 1, transform: 'none', borderRadius: '20px 4px 20px 20px' },
    ],
    360,
  )
  const land = () => {
    ghost.remove()
    mine.style.opacity = ''
  }
  flight?.finished.then(land, land)
  const end = (immediate = false) => {
    if (finished) return
    finished = true
    clearTimeout(timer)
    cancelAnimationFrame(scroll)
    const restoreFocus = document.activeElement === reveal || document.activeElement === dots
    dots.remove()
    reveal.hidden = true
    body.style.visibility = ''
    land()
    if (restoreFocus) (body.querySelector('button') || mine)?.focus({ preventScroll: true })
    // A throttled compositor can run the reveal timer before the final
    // animation frame. Finish at the new content edge unless the reader
    // has scrolled back through the conversation.
    if (!interrupted || immediate) list.scrollTop = list.scrollHeight
    if (immediate) flight?.cancel()
    else
      animate(
        body,
        [
          { opacity: 0, transform: 'translateY(10px) scale(.985)' },
          { opacity: 1, transform: 'none' },
        ],
        280,
      )
    reveal.onclick = null
    list.removeEventListener('pointerdown', interact)
    list.removeEventListener('wheel', interact)
    system.removeEventListener('change', onMotion)
    window.removeEventListener('resize', onMotion)
  }
  function interact() {
    interrupted = true
    cancelAnimationFrame(scroll)
    flight?.cancel()
  }
  function smooth(now) {
    const f = clamp((now - start) / 360, 0, 1)
    list.scrollTop = previous + (dest - previous) * (1 - (1 - f) ** 3)
    if (f < 1) scroll = requestAnimationFrame(smooth)
  }
  list.addEventListener('pointerdown', interact, { passive: true })
  list.addEventListener('wheel', interact, { passive: true })
  const onMotion = () => end(true)
  system.addEventListener('change', onMotion)
  window.addEventListener('resize', onMotion, { once: true })
  scroll = requestAnimationFrame(smooth)
  timer = setTimeout(() => end(), 390)
  reveal.onclick = dots.onclick = () => end(true)
  return () => end(true)
}

export function focusMask(root, target, tip, enabled, previous) {
  const ring = document.createElement('div')
  ring.className = 'focus-ring'
  ring.setAttribute('aria-hidden', 'true')
  if (enabled) document.body.append(ring)
  const screen = root.firstElementChild
  screen.classList.toggle('focused', enabled)
  target.classList.add('target')
  screen.append(tip)
  let last,
    frame = 0
  const place = () => {
    const r = target.getBoundingClientRect(),
      h = tip.offsetHeight
    const w = tip.offsetWidth,
      pad = 10
    const bottom = window.visualViewport?.height || innerHeight
    const below = r.bottom + 24,
      above = r.top - h - 24
    const side = r.right + 28 + w < innerWidth - 12 || r.left - w - 28 > 12
    const inline = !side && below + h > bottom - 12 && above < 76
    const top = side
      ? clamp(r.top + (r.height - h) / 2, 76, Math.max(76, bottom - h - 12))
      : below + h <= bottom - 12
        ? below
        : above
    const left = side
      ? r.right + 28 + w < innerWidth - 12
        ? r.right + 28
        : r.left - w - 28
      : (innerWidth - w) / 2
    // The inline fallback is stable on short screens. Switching between
    // inline and fixed on every scroll would keep changing document height.
    if (!last || last.height !== bottom || last.width !== innerWidth) {
      tip.classList.toggle('inline', inline)
      if (inline) {
        tip.style.top = ''
        tip.style.left = ''
      }
    }
    if (!tip.classList.contains('inline'))
      Object.assign(tip.style, { left: left + 'px', top: clamp(top, 72, Math.max(72, bottom - h - 12)) + 'px' })
    const rect = { left: r.left - pad, top: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 }
    Object.assign(ring.style, {
      left: rect.left + 'px',
      top: rect.top + 'px',
      width: rect.w + 'px',
      height: rect.h + 'px',
    })
    if (!last) {
      if (enabled && previous) {
        const a = previous
        // The spread scales along with the ring. Even a transition from
        // a tiny icon to a full form must cover all four viewport edges.
        const spread = Math.max(2, rect.h / a.h, rect.w / a.w) * 110
        ring.style.setProperty('--spread', spread + 'vmax')
        const flight = animate(
          ring,
          [
            {
              transform:
                'translate(' +
                (a.left - rect.left) +
                'px,' +
                (a.top - rect.top) +
                'px) scale(' +
                a.w / rect.w +
                ',' +
                a.h / rect.h +
                ')',
            },
            { transform: 'none' },
          ],
          300,
        )
        const reset = () => ring.style.removeProperty('--spread')
        flight?.finished.then(reset, reset)
      } else if (enabled) animate(ring, [{ opacity: 0 }, { opacity: 1 }], 300)
      animate(
        tip,
        [
          { opacity: 0, transform: 'translateY(9px) scale(.98)' },
          { opacity: 1, transform: 'none' },
        ],
        300,
      )
    }
    last = { ...rect, height: bottom, width: innerWidth }
  }
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(place)
  }
  const observer = new ResizeObserver(schedule)
  observer.observe(target)
  observer.observe(tip)
  window.addEventListener('resize', schedule)
  window.visualViewport?.addEventListener('resize', schedule)
  root.addEventListener('scroll', schedule, { passive: true })
  const old = target.getAttribute('aria-describedby')
  tip.id = 'guide-instructions'
  target.setAttribute('aria-describedby', tip.id)
  place()
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    window.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('resize', schedule)
    root.removeEventListener('scroll', schedule)
    if (old) target.setAttribute('aria-describedby', old)
    else target.removeAttribute('aria-describedby')
    const r = enabled && ring.getBoundingClientRect()
    ring.remove()
    tip.remove()
    screen.classList.remove('focused')
    target.classList.remove('target')
    return r?.width && r?.height ? { left: r.left, top: r.top, w: r.width, h: r.height } : null
  }
}

// Use frame-local coordinates for measuring each tile, then map to the
// outer viewport. This also covers the shell's scaled tablet layout.
function onScreen(node, frame) {
  const r = node.getBoundingClientRect()
  if (!frame) return r
  const f = frame.getBoundingClientRect(),
    sx = f.width / frame.offsetWidth,
    sy = f.height / frame.offsetHeight
  return { left: f.left + r.left * sx, top: f.top + r.top * sy, width: r.width * sx, height: r.height * sy }
}
function destination(a, b) {
  const dx = b.left - a.left + (b.width - a.width) / 2,
    dy = b.top - a.top + (b.height - a.height) / 2
  return 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + b.width / a.width + ',' + b.height / a.height + ')'
}
function movingTile(doc, source, from) {
  const tile = doc.createElement('div')
  tile.setAttribute('aria-hidden', 'true')
  tile.dataset.guideFlight = ''
  Object.assign(tile.style, {
    position: 'fixed',
    top: from.top + 'px',
    left: from.left + 'px',
    width: from.width + 'px',
    height: from.height + 'px',
    display: 'grid',
    placeItems: 'center',
    borderRadius: '34%',
    color: 'white',
    pointerEvents: 'none',
    zIndex: '2147480',
    boxShadow: 'inset 0 1px 5px #ffff,0 10px 30px #52418925',
    background: getComputedStyle(source).backgroundImage || 'linear-gradient(145deg,#c5cdff,#b09bec,#ffcce9)',
  })
  const glyph = doc.importNode(source.querySelector('svg'), true)
  glyph.style.width = glyph.style.height = '54%'
  tile.append(glyph)
  doc.body.append(tile)
  return tile
}
const glide = 'cubic-bezier(.38,0,.18,1)'
const expandGlow = [
  { transform: 'translate(-50%,-50%) scale(.015)', opacity: 0 },
  { transform: 'translate(-50%,-50%) scale(.23)', opacity: 0.95, offset: 0.36 },
  { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
]
function glowAt(doc, box) {
  const halo = doc.createElement('i')
  halo.dataset.guideGlow = ''
  halo.setAttribute('aria-hidden', 'true')
  const dim = document.documentElement.classList.contains('dark')
  Object.assign(halo.style, {
    position: 'fixed',
    pointerEvents: 'none',
    zIndex: 2147481,
    left: box.left + box.width / 2 + 'px',
    top: box.top + box.height / 2 + 'px',
    width: '180vmax',
    height: '180vmax',
    opacity: 0,
    background: dim
      ? 'radial-gradient(closest-side,#dddfff,#9d8affad 30%,#fbabc13d 54%,transparent 84%)'
      : 'radial-gradient(closest-side,#fff,#ffefd9eb 22%,#efc8f685 47%,transparent 78%)',
  })
  doc.body.append(halo)
  return halo
}
export function finishGlow(orb, done) {
  if (reduced() || !orb?.animate) {
    done()
    return
  }
  const halo = glowAt(document, orb.getBoundingClientRect())
  const pulse = animate(halo, expandGlow, 650, { easing: glide })
  let active = true
  const land = () => {
    halo.remove()
    if (active && orb.isConnected) done()
  }
  pulse.finished.then(land, land)
  return () => {
    active = false
    pulse.cancel()
    halo.remove()
  }
}
function flightKeys(a, b) {
  return [
    { transform: 'none', opacity: 1 },
    { transform: destination(a, b), opacity: 0.93, offset: 0.84 },
    { transform: destination(a, b), opacity: 0 },
  ]
}
const appearAt = (offset, amount) => [
  { opacity: 0, translate: '0 ' + amount + 'px' },
  { opacity: 0, translate: '0 ' + amount + 'px', offset },
  { opacity: 1, translate: '0 0' },
]
// The OS owns the animation clock and can finish every track immediately
// when another navigation arrives. Invisible or rearranged tiles are skipped.
export async function finishHome(from, home, windowNode, frames) {
  const doc = home.contentDocument
  if (!doc || reduced()) return
  const tasks = []
  const play = (node, keys, final) => tasks.push(frames(node, keys, 650, glide, final))
  const source = document.querySelector('.complete .orb-icon')
  const visible = [...doc.querySelectorAll('[data-app]')].filter((el) => {
    const r = el.getBoundingClientRect()
    return (
      r.width > 0 &&
      r.left >= -1 &&
      r.top >= -1 &&
      r.right <= home.offsetWidth + 1 &&
      r.bottom <= home.offsetHeight + 1 &&
      getComputedStyle(el).visibility !== 'hidden' &&
      Number(getComputedStyle(el).opacity) > 0
    )
  })
  const target = visible.find((el) => el.dataset.app === source?.dataset.app)
  const tile = target?.querySelector('.tile')
  let ghost, halo
  try {
    const orb = document.querySelector('#guide .mini .ember')
    if (orb) {
      halo = glowAt(parent.document, onScreen(orb, from))
      play(halo, expandGlow, { opacity: '0' })
    }
    if (tile && source) {
      const start = onScreen(source, from),
        end = onScreen(tile, home)
      if (start.width > 0 && end.width > 0) {
        ghost = movingTile(parent.document, source, start)
        source.style.visibility = 'hidden'
        play(ghost, flightKeys(start, end), { opacity: '0' })
      }
    }
    play(windowNode, [{ opacity: 1 }, { opacity: 0, offset: 0.84 }, { opacity: 0 }], { opacity: '0' })
    if (!lite()) {
      for (const el of doc.querySelectorAll('#hmdock,[data-guide-dock]')) play(el, appearAt(0.16, 32))
      let index = 0
      for (const el of visible) {
        if (el.closest('#hmdock') && el !== target) continue
        play(el, appearAt(el === target ? 0.62 : Math.min(0.42, 0.08 + index++ * 0.04), el === target ? 0 : 14))
      }
    }
    await Promise.all(tasks)
  } finally {
    ghost?.remove()
    halo?.remove()
    if (source) source.style.visibility = ''
  }
}

// The standalone tour has no authenticated desktop. Land on the matching
// working shortcut in its local tray, preserving the normal sign-in boundary.
export function finishLocal(root, source, rect) {
  if (reduced()) return
  const tray = root.querySelector('.guide-dock')
  const target = tray?.querySelector('[data-destination]')
  if (!target) return
  if (source && rect?.width) {
    const end = onScreen(target)
    const ghost = movingTile(document, source, rect)
    const flight = animate(ghost, flightKeys(rect, end), 650, { easing: glide })
    if (flight)
      flight.finished.then(
        () => ghost.remove(),
        () => ghost.remove(),
      )
    else ghost.remove()
  }
  animate(tray, appearAt(0.12, 30), 650)
  for (const [i, item] of [...tray.children].entries())
    animate(item, appearAt(item === target ? 0.6 : 0.12 + i * 0.055, 10), 650)
  animate(root.querySelector('.intro'), appearAt(0.15, 12), 520)
  animate(root.querySelector('.actions'), appearAt(0.25, 9), 580)
}

export function closeSheet(sheet) {
  if (!sheet.open || sheet.dataset.closing) return
  sheet.dataset.closing = 'true'
  const exit = animate(
    sheet,
    [
      { transform: getComputedStyle(sheet).transform, opacity: getComputedStyle(sheet).opacity },
      { transform: 'translateY(32px) scale(.98)', opacity: 0 },
    ],
    180,
  )
  const finish = () => {
    if (!sheet.dataset.closing) return
    delete sheet.dataset.closing
    sheet.close()
  }
  if (exit) exit.finished.then(finish, finish)
  else finish()
}

// Keep the header and spotlight on their own planes. Descendant controls
// may animate without changing the target's measured bounding rectangle.
export function practiceTransition(current, old, opened) {
  if (reduced()) return
  if (old?.matches('.desktop,.exercise')) {
    old.querySelector('header').style.visibility = 'hidden'
  }
  retire(old, 'scale(.99)')
  const content = current.querySelector('.center,.surface,.stack')
  if (!content) return
  if (opened && current.querySelector('[data-target="role.add"]')) {
    // The parent stays in place so the spotlight can measure its target.
    animate(content, [{ opacity: 0.05 }, { opacity: 1 }], 320)
    for (const row of content.querySelectorAll('.band h2,p')) {
      const box = row.getBoundingClientRect()
      row.style.transformOrigin =
        opened.left + opened.width / 2 - box.left + 'px ' + (opened.top + opened.height / 2 - box.top) + 'px'
      animate(row, [{ transform: 'scale(.55)' }, { transform: 'none' }], 300)
    }
  } else {
    animate(content, [{ opacity: 0.1 }, { opacity: 1 }], 260)
    const controls = content.querySelectorAll('.form > :not(.primary),.apps>.app>span')
    for (const [i, el] of [...controls].entries()) {
      if (el.matches('[data-target]') || el.querySelector('[data-target]')) continue
      animate(
        el,
        [
          { opacity: 0.2, transform: 'translateY(9px)' },
          { opacity: 1, transform: 'none' },
        ],
        280,
        { delay: Math.min(i * 25, 95), fill: 'backwards' },
      )
    }
  }
}

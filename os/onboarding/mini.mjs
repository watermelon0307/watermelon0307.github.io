// An isolated, four-gesture playground. Only the step, completed lesson
// and two public app IDs can cross into the guide's storage.
import { animate, reduced, lite, finishGlow } from './motion.mjs'
import { activeEase } from './spring.mjs'
import { status } from './engine.mjs'
import { brand, icon } from './icons.mjs'

const clamp = (v, a, b) => Math.max(a, Math.min(v, b))
const rect = (el) => el.getBoundingClientRect()
const centre = (r) => ({ x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 })
const position = (x, y, s = 1) => 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + s + ')'
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const keyed = (el) => [...el.querySelectorAll('[data-share]')]
const symbol = (name, title) =>
  '<span class="mini-icon" data-glyph="' +
  name +
  '" data-share="' +
  name +
  '">' +
  icon(name, 32) +
  '</span><span class="mini-label">' +
  title +
  '</span>'
const orb = `<div class="ember" aria-hidden="true" data-share="ember">
  <i class="ember-shadow"></i><i class="ember-path"></i>
  <div class="ember-body">
    <i class="ember-sheen"></i><i class="ember-glint"></i>
    <div class="ember-face"><i></i><span></span><i></i></div>
  </div>
  <i class="flick f-one"></i><i class="flick f-two"></i><i class="flick f-three"></i>
</div>`
const cue = (name) => '<span aria-hidden="true" class="gesture-cue ' + name + '"><i></i></span>'

export function miniPage(t, button, round, skip) {
  return `<header>${brand}<div class="cluster">${round('lang', 'globe')}${skip()}</div></header>
    <div class="mini-stage" data-nog="1">
      <div class="mini-light" aria-hidden="true"></div>
      <div class="mini-scene"></div>
    </div>
    <footer class="mini-foot">
      <button type="button" data-mini="back" class="mini-back">${icon('back', 16)}${t('mini.back')}</button>
      <div class="mini-position" role="progressbar" aria-label="${t('mini.step')}" aria-valuemin="1" aria-valuemax="4">
       <small></small><div class="mini-stops" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      </div>
      ${button('pause', icon('pause', 19), 'mini-pause', 'aria-label="' + t('pause') + '"')}
    </footer>
    <div class="sr" role="status" aria-atomic="true"></div>`
}

// Invert an element's final box from its actual, possibly interrupted pose.
// Transforms and opacity do all the work after the two layout reads.
function morph(node, a, b, ms, curve = activeEase) {
  if (!a?.width || !a.height || !b.width || !b.height || reduced()) return
  const from = centre(a),
    to = centre(b)
  if (distance(from, to) < 0.2 && Math.abs(a.width - b.width) < 0.2 && Math.abs(a.height - b.height) < 0.2)
    return
  const start =
    'translate3d(' +
    (from.x - to.x) +
    'px,' +
    (from.y - to.y) +
    'px,0) scale(' +
    a.width / b.width +
    ',' +
    a.height / b.height +
    ')'
  return animate(node, [{ transform: start }, { transform: 'none' }], ms, { easing: curve })
}

export function mountMini({ root, t, book, log, prefs, feedback, finish, pause }) {
  const { apps, steps } = book.mini
  const stage = root.querySelector('.mini-stage')
  const light = root.querySelector('.mini-light')
  const scene = root.querySelector('.mini-scene')
  const back = root.querySelector('[data-mini=back]')
  const progress = root.querySelector('.mini-position')
  const dots = [...progress.querySelectorAll('i')]
  const say = root.querySelector('[role=status]')
  const controller = new AbortController()
  const listen = (el, type, fn, options = {}) =>
    el.addEventListener(type, fn, { ...options, signal: controller.signal })
  let step = log.state.current.step
  let pair = log.state.current.pair || apps.slice(0, 2)
  let chosen = '',
    drag = null,
    raf = 0,
    suppress = false,
    destroyed = false
  let landing,
    glowMotion,
    reflow = 0
  const title = () => t(steps[step].title)
  const q = (s) => scene.querySelector(s)
  function displayPosition(position, scrubbing = false) {
    progress.classList.toggle('scrubbing', scrubbing)
    let offset = 0
    dots.forEach((dot, i) => {
      const fill = Math.max(0, 1 - Math.abs(position - i))
      dot.style.setProperty('--fill', fill)
      dot.style.setProperty('--offset', offset + 'px')
      offset += 18 * fill
    })
  }
  const addFocus = () => {
    const el = q('[data-focus]')
    if (step === 1 && el) el.style.setProperty('--drag-distance', el.offsetWidth / 3 + 'px')
    if (!el || !prefs.spot) {
      light.hidden = true
      return
    }
    const before = !light.hidden && light.style.width ? rect(light) : null
    const container = rect(stage),
      target = rect(el)
    const size = Math.max(105, Math.min(380, Math.max(target.width, target.height) * 1.33))
    const mid = centre(target)
    glowMotion?.cancel()
    light.hidden = false
    Object.assign(light.style, {
      width: size + 'px',
      height: size + 'px',
      left: mid.x - container.left - size / 2 + 'px',
      top: mid.y - container.top - size / 2 + 'px',
    })
    const after = rect(light)
    glowMotion = before
      ? morph(light, before, after, 300)
      : animate(light, [{ opacity: 0 }, { opacity: 1 }], 300)
  }
  const label = (key) => (key === 'life' ? t('life.budget') : t(key))
  const tile = (key, mode) => {
    const contents = symbol(key, label(key))
    if (mode === 'tool')
      return `<button type="button" data-do="practice:${key}" data-tool="${key}" class="mini-item">${contents}</button>`
    if (mode === 'drag')
      return `<button type="button" class="mini-item" data-mini="tile" data-tile="${key}" aria-pressed="false" aria-describedby="mini-instruction">${contents}</button>`
    return '<div class="mini-item">' + contents + '</div>'
  }
  function desktop(open) {
    const items = [...apps]
    const index = items.indexOf(pair[1])
    const folder = `<div class="mini-item"><div class="dir-slot mini-icon" ${open ? 'data-slot' : 'data-share="dir"'}>${pair.map((k) => '<i class="mini-icon" data-glyph="' + k + '">' + icon(k, 14) + '</i>').join('')}</div><span class="mini-label">${t('folder')}</span></div>`
    return `<div class="mini-board">
      <div class="mini-grid" aria-hidden="true">${items.map((k, i) => (i === index ? folder : k === pair[0] ? '' : tile(k))).join('')}</div>
      ${open ? `<div class="mini-dir" data-share="dir"><div class="mini-pair">${pair.map((k) => tile(k)).join('')}</div></div>` : ''}
    </div>`
  }
  function view() {
    const caption = '<h1 id="mini-title">' + title() + '</h1>'
    const head = '<div class="mini-caption">' + orb + caption + '</div>'
    switch (step) {
      case 0:
        return `<div class="mini-caption">${orb}${caption}<p>${t('mini.send')}</p></div>
          <button type="button" data-mini="send" class="mini-composer" aria-label="${t('mini.send')} · ${t('mini.hi')}">
            <span class="mini-hi">${t('mini.hi')}</span><span class="mini-submit" data-share="chat" data-focus>${icon('arrow', 24)}${cue('cue-tap')}</span>
          </button>`
      case 1:
        return (
          head +
          `<p class="sr" id="mini-instruction">${t('mini.combine')}</p>
          <div class="mini-board"><div class="mini-grid" role="group" aria-labelledby="mini-title" data-focus>${apps.map((k) => tile(k, 'drag')).join('')}${cue('cue-drag')}</div></div>
          <small class="mini-selection" aria-live="polite"></small>`
        )
      case 2:
        return (
          head +
          desktop(true) +
          `<button type="button" class="mini-home" data-mini="home" aria-label="${t('mini.homeTap')}" data-focus>
          <span class="lift-track" aria-hidden="true">${icon('back', 22)}${cue('cue-lift')}</span><i class="home-line" data-share="search"></i>
        </button>`
        )
      case 3:
        return (
          head +
          desktop(false) +
          `<button type="button" class="mini-search" data-mini="search" data-share="search" data-focus aria-describedby="mini-pull">
          ${icon('search', 19)}${t('mini.search')}${cue('cue-pull')}
        </button><p class="sr" id="mini-pull">${t('mini.pull')}</p>`
        )
      case 4:
        return `<div class="mini-caption">${orb}${caption}<p>${t('mini.sub')}</p></div>
          <section class="mini-tools" aria-label="${t('mini.tool')}">
            <label class="mini-filter" data-share="search" data-focus>${icon('search', 19)}
              <input type="search" placeholder="${t('mini.search')}" aria-label="${t('mini.type')}" maxlength="70" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false">
            </label>
            <div class="mini-grid" role="group" aria-label="${t('mini.tool')}">${apps.map((k) => tile(k, 'tool')).join('')}</div>
            <p role="status" hidden>${t('mini.noResults')}</p>
          </section>
          <button type="button" class="primary mini-continue" data-mini="continue">${t('mini.next')}${icon('arrow', 21)}</button>`
    }
  }

  function draw(from = step, initial = false) {
    const before = new Map(keyed(scene).map((el) => [el.dataset.share, rect(el)]))
    // Both icons converge on the drop target. The opened folder grows
    // from that tile, then shrinks to its new slot on the home gesture.
    if (from === 1 && step === 2) before.set('dir', before.get(pair[1]))
    const bubble = q('.mini-hi')
    const origin = bubble && rect(bubble)
    const companion = q('.ember')
    for (const track of companion?.getAnimations() || []) track.cancel()
    const keepFocus = scene.contains(document.activeElement)
    chosen = ''
    scene.classList.remove('engaged', 'choosing')
    scene.style.transform = scene.style.opacity = ''
    for (const animation of scene.getAnimations()) animation.cancel()
    root.dataset.step = step
    scene.innerHTML = view()
    if (companion) q('.ember').replaceWith(companion)
    back.style.visibility = step === 0 ? 'hidden' : ''
    const n = Math.min(4, step + 1)
    progress.setAttribute('aria-valuenow', n)
    progress.querySelector('small').textContent = '0' + n
    displayPosition(n - 1)
    root.parentNode.setAttribute('aria-label', title())
    const note =
      !initial && from === 0 && step === 1
        ? t('mini.sent')
        : !initial && from === 1 && step === 2
          ? t('mini.folder')
          : ''
    say.textContent = [note, t('mini.step') + ' ' + n + ' / 4', title()].filter(Boolean).join(' · ')
    if (step === 1) q('.mini-grid').setAttribute('aria-describedby', 'mini-instruction')
    if (keepFocus) {
      // Keep keyboard focus in the same reading order, not on a new
      // action that could be activated by a repeating key.
      root.parentNode.focus({ preventScroll: true })
    }
    addFocus()
    if (reduced() || initial) return
    const after = keyed(scene).map((el) => [el, rect(el)])
    const dir = step >= from ? 1 : -1
    const intro = q('h1')
    animate(
      intro,
      [
        { opacity: 0, transform: 'translateY(11px)', filter: lite() ? 'none' : 'blur(5px)' },
        { opacity: 1, transform: 'none', filter: 'none' },
      ],
      280,
    )
    const subtitle = q('.mini-caption p')
    if (subtitle)
      animate(
        subtitle,
        [
          { opacity: 0, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'none' },
        ],
        280,
        { delay: 40, fill: 'backwards' },
      )
    for (const [el, end] of after) {
      const key = el.dataset.share
      if (el.closest('.mini-pair') && before.has('dir')) continue
      if (before.has(key)) {
        const time =
          key === 'dir' || key === 'ember' || key === 'search' || (key === 'chat' && from === 0) ? 400 : 280
        morph(el, before.get(key), end, time)
      } else if (!el.closest('.mini-pair')) {
        const delay = origin && step === 1 ? (apps.indexOf(key) >= 3 ? 210 : 80) : 0
        animate(
          el,
          [
            { opacity: 0, transform: position(dir * 19, 9, 0.91) },
            { opacity: 1, transform: 'none' },
          ],
          320,
          { delay, fill: 'backwards' },
        )
      }
    }
    if (!lite()) {
      const labels = scene.querySelectorAll('.mini-label,.lift-track')
      labels.forEach((label, i) =>
        animate(
          label,
          [
            { opacity: 0, transform: 'translateY(5px)' },
            { opacity: 1, transform: 'none' },
          ],
          240,
          {
            delay: (origin && step === 1 ? (i >= 3 ? 230 : 125) : 55) + Math.min(i, 5) * 17,
            fill: 'backwards',
          },
        ),
      )
    }
    const cta = q('.mini-continue,.mini-composer')
    if (cta)
      animate(
        cta,
        [
          { opacity: 0, transform: position(0, 14, 0.98) },
          { opacity: 1, transform: 'none' },
        ],
        320,
      )
    if (origin && step === 1) {
      // Carry the actual fixed reply from the composer into its chat tile.
      const dest = after.find(([el]) => el.dataset.share === 'chat')[1]
      const ghost = document.createElement('span')
      ghost.textContent = t('mini.hi')
      ghost.className = 'mini-sent'
      ghost.setAttribute('aria-hidden', 'true')
      Object.assign(ghost.style, { left: origin.left - 14 + 'px', top: origin.top - 11 + 'px' })
      root.append(ghost)
      const a = centre(rect(ghost)),
        b = centre(dest)
      const dx = b.x - a.x,
        dy = b.y - a.y
      const travel = animate(
        ghost,
        [
          { transform: 'none', opacity: 0.2 },
          { transform: position(dx * 0.12 + 10, dy * 0.09), opacity: 1, offset: 0.2 },
          { transform: position(dx * 0.69 + 8, dy * 0.73, 0.87), opacity: 0.95, offset: 0.66 },
          { transform: position(dx, dy, 0.42), opacity: 0 },
        ],
        400,
        { easing: 'cubic-bezier(.32,0,.35,1)' },
      )
      const clear = () => ghost.remove()
      if (travel) travel.finished.then(clear, clear)
      else clear()
    }
  }

  function go(target, icons = pair) {
    if (destroyed || target < 0 || target >= steps.length) return
    landing?.()
    landing = null
    root.querySelector('.mini-sent')?.remove()
    cancel(true)
    const previous = step
    step = target
    pair = icons
    log.track('mini', step, status.active, pair)
    draw(previous)
    feedback()
  }
  function complete(event, icons) {
    if (destroyed || steps[step].event !== event || landing) return
    if (steps[step].lesson) log.mark(steps[step].lesson)
    if (step !== steps.length - 1) return go(step + 1, icons)
    const leave = () => {
      if (destroyed || !root.isConnected) return
      log.track('mini', step, status.done)
      feedback()
      finish()
    }
    if (window.WOS?.live) leave()
    else landing = finishGlow(q('.ember'), leave)
  }
  function previous() {
    if (step > 0) go(step - 1)
    else pause()
  }
  function select(key) {
    if (!apps.includes(key) || step !== 1) return
    if (chosen && chosen !== key) return complete('folder.created', [chosen, key])
    chosen = chosen === key ? '' : key
    scene.classList.toggle('choosing', !!chosen)
    for (const item of scene.querySelectorAll('[data-tile]'))
      item.setAttribute('aria-pressed', item.dataset.tile === chosen)
    q('.mini-selection').textContent = chosen ? t('mini.picked') : ''
    feedback()
  }
  function filter(el) {
    const query = el.value.normalize('NFKC').trim().toLocaleLowerCase()
    const tools = [...scene.querySelectorAll('[data-tool]')]
    const boxes = tools.map(rect)
    for (const item of tools) {
      const key = item.dataset.tool
      const words = [label(key), t(key), t('group.' + key), t('quick.' + key), key]
      item.hidden = !words.some((word) => word.normalize('NFKC').toLocaleLowerCase().includes(query))
    }
    const empty = tools.every((el) => el.hidden)
    q('.mini-tools p').hidden = !empty
    const dest = tools.map(rect)
    tools.forEach((item, i) => {
      if (!item.hidden) morph(item, boxes[i], dest[i], 280)
    })
  }
  // A touch drag may or may not generate a compatibility click. A new
  // press anywhere, including on Skip, must always be handled normally.
  listen(
    root,
    'pointerdown',
    () => {
      suppress = false
    },
    { capture: true },
  )
  listen(root, 'click', (e) => {
    if (suppress && e.detail) {
      suppress = false
      e.preventDefault()
      e.stopImmediatePropagation()
      return
    }
    const el = e.target.closest('[data-mini]')
    if (!el) return
    switch (el.dataset.mini) {
      case 'send':
        complete('message.sent')
        break
      case 'tile':
        select(el.dataset.tile)
        break
      case 'home':
        complete('home.returned')
        break
      case 'search':
        complete('tools.opened')
        break
      case 'continue':
        complete('mini.finished')
        break
      case 'back':
        previous()
        break
    }
  })
  listen(root, 'input', (e) => {
    if (e.target.matches('.mini-filter input')) filter(e.target)
  })
  listen(document, 'keydown', (e) => {
    if (destroyed || e.isComposing || e.repeat || e.defaultPrevented || document.querySelector('dialog[open]'))
      return
    if (e.target.matches('input,textarea,[contenteditable=true]')) {
      if (e.key === 'Escape' && e.target.matches('.mini-filter input') && !e.target.value) {
        e.target.blur()
        e.preventDefault()
      }
      return
    }
    if (e.key === 'ArrowLeft' && step > 0) {
      e.preventDefault()
      previous()
    } else if (e.key === 'ArrowUp' && step === 2) {
      e.preventDefault()
      complete('home.returned')
    } else if (
      step === 3 &&
      (e.key === 'ArrowDown' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'))
    ) {
      e.preventDefault()
      complete('tools.opened')
      q('input')?.focus({ preventScroll: true })
    }
  })

  // Sample target rectangles once when the finger takes over. Pointer
  // moves update only transforms and opacity, at most once per paint.
  function start(e) {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('input,textarea,select,[data-tool]')) return
    const item = e.target.closest('[data-tile]')
    const el = item?.querySelector('.mini-icon')
    const targets = item
      ? [...scene.querySelectorAll('[data-tile]')].map((node) => {
          const icon = node.querySelector('.mini-icon'),
            box = rect(icon)
          return { node, icon, mid: centre(box), size: box.width }
        })
      : []
    const directory = q('.mini-dir')
    const block = directory && rect(directory)
    const slot = q('[data-slot]')
    const to = slot && rect(slot)
    const bar = q('.mini-search')
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      px: e.clientX,
      py: e.clientY,
      time: e.timeStamp,
      vx: 0,
      vy: 0,
      dx: 0,
      dy: 0,
      mode: '',
      width: stage.clientWidth,
      height: Math.max(118, Math.min(248, stage.clientHeight * 0.34)),
      item,
      el,
      targets,
      source: targets.find((t) => t.node === item),
      over: null,
      directory,
      grid: q('.mini-grid'),
      block,
      to,
      bar,
    }
  }
  function highlight(d, hover) {
    if (d.over === hover) return
    d.over?.node.classList.remove('near')
    d.over = hover
    if (hover) {
      hover.node.classList.add('near')
      if (prefs.haptic) navigator.vibrate?.(6)
    }
  }
  function move(e) {
    const d = drag
    if (!d || e.pointerId !== d.id) return
    d.dx = e.clientX - d.x
    d.dy = e.clientY - d.y
    const dt = Math.max(1, e.timeStamp - d.time)
    d.vx = 0.32 * d.vx + (0.68 * (e.clientX - d.px)) / dt
    d.vy = 0.32 * d.vy + (0.68 * (e.clientY - d.py)) / dt
    d.px = e.clientX
    d.py = e.clientY
    d.time = e.timeStamp
    if (!d.mode) {
      if (Math.max(Math.abs(d.dx), Math.abs(d.dy)) < 6) return
      d.mode = d.item
        ? 'drag'
        : Math.abs(d.dx) > Math.abs(d.dy)
          ? 'side'
          : step === 2
            ? 'lift'
            : step === 3
              ? 'pull'
              : 'edge'
      if (stage.isConnected) stage.setPointerCapture?.(e.pointerId)
      scene.classList.add('engaged')
      d.item?.classList.add('holding')
      for (const node of [scene, d.el, d.directory, d.grid, d.bar]) {
        for (const a of node?.getAnimations() || [])
          if (a.effect?.getKeyframes().some((k) => k.transform != null)) a.cancel()
      }
    }
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(() => {
      if (d === drag) paint(d)
    })
  }
  function aim(d) {
    const point = { x: d.source.mid.x + d.dx, y: d.source.mid.y + d.dy }
    const options = d.targets.filter((t) => t !== d.source && distance(point, t.mid) < 0.73 * t.size)
    return options.sort((a, b) => distance(point, a.mid) - distance(point, b.mid))[0] || null
  }
  const rubber = (amount, limit) => Math.sign(amount) * limit * (1 - Math.exp(-Math.abs(amount) / limit))
  function paint(d) {
    const { dx, dy } = d
    if (d.mode === 'drag') {
      const hit = aim(d)
      highlight(d, hit)
      const nx = hit ? (hit.mid.x - d.source.mid.x - dx) * 0.33 : 0
      const ny = hit ? (hit.mid.y - d.source.mid.y - dy) * 0.33 : 0
      d.el.style.transform = position(dx + nx, dy + ny, reduced() ? 1 : hit ? 0.84 : 1.06)
    } else if (d.mode === 'lift') {
      const f = clamp(-dy / d.height, 0, 1)
      const a = centre(d.block),
        b = centre(d.to)
      const rise = dy > 0 ? rubber(dy, 30) : -Math.sin(f * Math.PI) * Math.min(d.height * 0.42, 76)
      if (!reduced()) displayPosition(step + f, true)
      if (!reduced())
        d.directory.style.transform = position(
          (b.x - a.x) * f,
          (b.y - a.y) * f + rise,
          1 - f * (1 - d.to.width / d.block.width),
        )
      d.grid.style.opacity = 0.2 + 0.8 * f
      d.directory.style.opacity = 1 - f * 0.28
    } else if (d.mode === 'pull') {
      const f = clamp(dy / d.height, 0, 1)
      if (!reduced()) {
        d.grid.style.transform = position(0, rubber(dy * 0.46, 70), 1 - 0.035 * f)
        d.bar.style.transform = position(0, rubber(dy * 0.15, 18), 1 + 0.1 * f)
      }
      d.grid.style.opacity = 1 - 0.55 * f
    } else if (!reduced()) {
      const reverse = step > 0 && d.mode === 'side' && dx > 0
      const x = reverse ? rubber(dx, d.width * 1.4) : rubber(dx, 38)
      if (d.mode === 'side')
        displayPosition(Math.min(3, step - (reverse ? clamp(dx / (d.width * 0.55), 0, 1) : 0)), true)
      scene.style.transform =
        d.mode === 'edge'
          ? position(0, rubber(dy, 26))
          : position(x, 0, 1 - 0.025 * Math.min(1, Math.abs(x) / d.width))
      if (reverse) scene.style.opacity = 1 - 0.4 * Math.min(1, dx / d.width)
    }
  }
  function cancel(preserve = false) {
    const d = drag
    drag = null
    cancelAnimationFrame(raf)
    if (!d?.mode) return
    if (stage.hasPointerCapture?.(d.id)) stage.releasePointerCapture(d.id)
    highlight(d, null)
    d.item?.classList.remove('holding')
    scene.classList.remove('engaged')
    if (preserve) return
    displayPosition(Math.min(step, 3))
    for (const node of [d.el, d.grid, d.directory, d.bar, scene]) {
      if (!node || (!node.style.transform && !node.style.opacity)) continue
      const start = { transform: node.style.transform || 'none', opacity: node.style.opacity || '1' }
      node.style.transform = node.style.opacity = ''
      const opacity = node === d.grid && step === 2 ? 0.2 : 1
      animate(node, [start, { transform: 'none', opacity }], 280, { easing: activeEase })
    }
  }
  function release(e) {
    const d = drag
    if (!d || d.id !== e.pointerId) return
    if (!d.mode) {
      drag = null
      return
    }
    suppress = true
    if (e.type !== 'pointerup') return cancel()
    d.dx = e.clientX - d.x
    d.dy = e.clientY - d.y
    const fling = e.timeStamp - d.time < 100
    const vertical = (v, velocity) => v > Math.min(88, d.height * 0.42) || (fling && velocity > 0.48 && v > 20)
    if (d.mode === 'drag') {
      const target = aim(d)
      if (target) {
        paint(d)
        complete('folder.created', [d.item.dataset.tile, target.node.dataset.tile])
        return
      }
    } else if (d.mode === 'lift' && vertical(-d.dy, -d.vy)) {
      complete('home.returned')
      return
    } else if (d.mode === 'pull' && vertical(d.dy, d.vy)) {
      complete('tools.opened')
      return
    } else if (
      d.mode === 'side' &&
      step > 0 &&
      (d.dx > d.width * 0.24 || (fling && d.vx > 0.55 && d.dx > 24))
    ) {
      previous()
      return
    }
    cancel()
  }
  listen(stage, 'pointerdown', start)
  listen(window, 'pointermove', move)
  for (const event of ['pointerup', 'pointercancel']) listen(window, event, release)
  listen(stage, 'lostpointercapture', (e) => {
    if (e.target === stage) release(e)
  })
  listen(stage, 'contextmenu', (e) => {
    if (e.target.closest('[data-tile],.mini-home')) e.preventDefault()
  })
  const resize = () => {
    cancel()
    cancelAnimationFrame(reflow)
    reflow = requestAnimationFrame(addFocus)
  }
  listen(window, 'resize', resize)
  listen(window, 'blur', () => cancel())
  listen(document, 'visibilitychange', () => {
    if (document.hidden) cancel()
  })
  let previousWidth, previousHeight
  const observer = new ResizeObserver((entries) => {
    const { width, height } = entries[0].contentRect
    if (previousWidth != null && (previousWidth !== width || previousHeight !== height)) resize()
    previousWidth = width
    previousHeight = height
  })
  draw(step, true)
  observer.observe(stage)
  return {
    previous,
    interrupt() {
      landing?.()
      landing = null
    },
    dispose() {
      destroyed = true
      cancel(true)
      controller.abort()
      landing?.()
      observer.disconnect()
      glowMotion?.cancel()
      cancelAnimationFrame(reflow)
    },
  }
}

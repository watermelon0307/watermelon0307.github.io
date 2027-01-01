import { esc, style, glyph, $, states } from './ui.mjs'
import { compile, copy, newId, branches } from './graph.mjs'

export function canvas(app) {
  const vp = $('#viewport'),
    world = $('#world'),
    map = $('#map svg'),
    points = new Map()
  let x = 0,
    y = 0,
    k = 1,
    drag,
    frame,
    boxMode = false,
    wire = null,
    pinch,
    bounds
  const selected = new Set()
  let cachedView, panFrame, settle
  const layer = $('#nodes'),
    wires = $('#wires')
  const boxes = new Map(),
    paths = new Map(),
    mini = new Map()
  const ns = 'http://www.w3.org/2000/svg'
  function svg(tag, parent, props) {
    const el = document.createElementNS(ns, tag)
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v)
    parent.appendChild(el)
    return el
  }
  const view = svg('rect', map, { fill: '#659afa10', stroke: '#5083c9', 'stroke-width': 5 })
  const miniNodes = svg('g', map, {}),
    hints = svg('g', wires, { 'pointer-events': 'none' })
  function visibleArea() {
    return { x, y, k }
  }
  // A replacement graph must own both the visible elements and the
  // interaction state before the editor accepts another pointer event.
  // Keep normal dragging, zoom and pan on the animation frame.
  function restore(view) {
    cancelGesture()
    selected.clear()
    app.inspect(false)
    if (!view || ![view.x, view.y, view.k].every(Number.isFinite) || view.k < 0.12 || view.k > 2.5) {
      fit()
    } else {
      x = view.x
      y = view.y
      k = view.k
    }
    clearTimeout(settle)
    if (frame) cancelAnimationFrame(frame)
    if (panFrame) cancelAnimationFrame(panFrame)
    panFrame = 0
    render()
  }
  function cancelGesture() {
    const ids = [...points.keys()]
    points.clear()
    drag = pinch = wire = null
    boxMode = false
    $('#selection').hidden = true
    for (const id of ids) if (vp.hasPointerCapture(id)) vp.releasePointerCapture(id)
    hint()
  }
  const graph = () => app.graph
  const node = (id) => graph().nodes.find((n) => n.id === id)
  function point(e) {
    const rect = vp.getBoundingClientRect()
    return { x: (e.clientX - rect.left - x) / k, y: (e.clientY - rect.top - y) / k }
  }
  function hint() {
    $('#hint').textContent = wire ? '點選下一個節點的輸入端 · Esc 取消' : boxMode ? '拖曳框選節點' : ''
  }
  function setWire(value) {
    wire = value
    hint()
    draw()
  }
  function select(id, more = false, open = true) {
    if (!more) selected.clear()
    if (id) {
      if (more && selected.has(id)) selected.delete(id)
      else selected.add(id)
    }
    draw()
    app.inspect(open)
  }
  function render() {
    frame = null
    if (!app.graph) return
    const g = graph(),
      list = g.nodes,
      byId = new Map(list.map((n) => [n.id, n]))
    const widthPx = vp.clientWidth,
      heightPx = vp.clientHeight
    cachedView = { x, y, k, widthPx, heightPx }
    vp.classList.toggle('wide-scene', list.length > 180)
    $('#studio').classList.toggle('large-graph', list.length > 180)
    vp.classList.toggle('distant', list.length > 180 && k < 0.36)
    const visible = (n) =>
      n.x * k + x < widthPx + 70 &&
      n.x * k + x + 192 * k > -70 &&
      n.y * k + y < heightPx + 70 &&
      n.y * k + y + 86 * k > -70
    const visibleNodes = list.filter(visible)
    const visibleIds = new Set(visibleNodes.map((n) => n.id))
    const numbers = new Map(list.map((n, i) => [n.id, i + 1]))
    for (const [id, b] of boxes)
      if (!visibleIds.has(id)) {
        b.el.remove()
        boxes.delete(id)
      }
    vp.style.backgroundPosition = x + 'px ' + y + 'px'
    vp.style.backgroundSize = 20 * Math.max(0.55, k) + 'px ' + 20 * Math.max(0.55, k) + 'px'
    transform()
    const port = (n, side, when = '') =>
      '<button class="port ' +
      side +
      ' ' +
      when +
      (wire?.from === n.id && wire.when === when ? ' armed' : '') +
      '" aria-label="' +
      (side === 'in' ? '連入' : when === 'true' ? '成立' : when === 'false' ? '不成立' : '連出') +
      '" data-when="' +
      when +
      '"></button>'
    for (const n of visibleNodes) {
      const status = app.run?.steps?.[n.id]?.status
      let box = boxes.get(n.id)
      if (!box) {
        const el = document.createElement('div')
        el.dataset.node = n.id
        el.tabIndex = 0
        layer.appendChild(el)
        box = { el }
        boxes.set(n.id, box)
      }
      const { el } = box,
        key = JSON.stringify([
          status,
          n.label,
          n.type,
          n.group,
          n.breakpoint,
          numbers.get(n.id),
          wire?.from === n.id ? wire.when : null,
        ])
      if (box.key !== key) {
        el.dataset.state = status || ''
        el.innerHTML =
          '<div class="face">' +
          glyph(n.type) +
          '<b>' +
          esc(n.label) +
          '</b></div><div class="meta"><span>' +
          esc(states[status] || style(n.type).category) +
          '</span><span>' +
          (n.group ? '▣ ' : '') +
          (n.breakpoint ? '● ' : '') +
          String(numbers.get(n.id)).padStart(2, '0') +
          '</span></div>' +
          (n.type === 'trigger' ? '' : port(n, 'in')) +
          (n.type === 'condition' ? port(n, 'out', 'true') + port(n, 'out', 'false') : port(n, 'out'))
        box.key = key
      }
      const css = 'node ' + (n.fold ? 'fold ' : '') + (selected.has(n.id) ? 'selected' : '')
      if (el.className !== css) el.className = css
      if (n.x !== box.x || n.y !== box.y) {
        el.style.transform = 'translate3d(' + Number(n.x) + 'px,' + Number(n.y) + 'px,0)'
        box.x = n.x
        box.y = n.y
      }
    }
    function curve(a, b, when, index) {
      const ax = a.x + 192,
        ay = a.y + (a.fold ? 60 : 86) * (when === 'true' ? 0.32 : when === 'false' ? 0.68 : 0.5),
        bx = b.x,
        by = b.y + (b.fold ? 30 : 43)
      const dx = Math.max(40, (bx - ax) * 0.48)
      let d =
        'M' + ax + ' ' + ay + ' C' + (ax + dx) + ' ' + ay + ' ' + (bx - dx) + ' ' + by + ' ' + bx + ' ' + by
      if (Math.abs(ay - by) > 110 && bx - ax < 0) {
        const middle = (ay + by) / 2
        d =
          'M' +
          ax +
          ' ' +
          ay +
          ' C' +
          (ax + 36) +
          ' ' +
          ay +
          ' ' +
          (ax + 36) +
          ' ' +
          middle +
          ' ' +
          ax +
          ' ' +
          middle +
          ' L' +
          bx +
          ' ' +
          middle +
          ' C' +
          (bx - 36) +
          ' ' +
          middle +
          ' ' +
          (bx - 36) +
          ' ' +
          by +
          ' ' +
          bx +
          ' ' +
          by
      }
      return (
        '<path class="wire-hit" data-edge="' +
        index +
        '" d="' +
        d +
        '"/><path class="wire ' +
        (when === 'error' ? 'err' : app.run?.steps?.[a.id]?.status === 'Completed' ? 'live' : '') +
        '" d="' +
        d +
        '"/>' +
        (when
          ? '<text x="' +
            (ax + bx) / 2 +
            '" y="' +
            ((ay + by) / 2 - 7) +
            '" text-anchor="middle" fill="#5777a0" font-size="11">' +
            esc(when === 'error' ? '錯誤' : String(branches(a)[when] || '未設定').slice(0, 12)) +
            '</text>'
          : '')
      )
    }
    const rendered = new Set()
    for (const [i, e] of g.edges.entries()) {
      const a = byId.get(e.from),
        b = byId.get(e.to)
      if (
        !a ||
        !b ||
        Math.max(a.x + 192, b.x) * k + x < -100 ||
        Math.min(a.x + 192, b.x) * k + x > widthPx + 100 ||
        Math.max(a.y + 86, b.y + 86) * k + y < -50 ||
        Math.min(a.y, b.y) * k + y > heightPx + 50
      )
        continue
      rendered.add(i)
      const key = [
        a.x,
        a.y,
        a.fold,
        b.x,
        b.y,
        b.fold,
        e.when,
        a.type === 'switch' ? JSON.stringify(a.config.cases) : '',
        app.run?.steps?.[a.id]?.status,
      ].join(',')
      let wireEntry = paths.get(i)
      // A removal can shift every following index before the next draw.
      if (wireEntry?.key === key) {
        wireEntry.edge = e
        continue
      }
      if (!wireEntry) {
        wireEntry = { el: svg('g', wires, {}) }
        paths.set(i, wireEntry)
      }
      wireEntry.el.innerHTML = curve(a, b, e.when, i)
      wireEntry.key = key
      wireEntry.edge = e
    }
    for (const [i, entry] of paths)
      if (!rendered.has(i)) {
        entry.el.remove()
        paths.delete(i)
      }
    hints.replaceChildren()
    if (drag?.type === 'wire' && wire && drag.target && byId.has(wire.from)) {
      const start = byId.get(wire.from),
        end = drag.target
      const ax = start.x + 192,
        ay =
          start.y +
          (start.fold ? 60 : 86) * (wire.when === 'true' ? 0.32 : wire.when === 'false' ? 0.68 : 0.5)
      svg('path', hints, {
        d:
          'M' +
          ax +
          ' ' +
          ay +
          ' C' +
          (ax + 70) +
          ' ' +
          ay +
          ' ' +
          (end.x - 70) +
          ' ' +
          end.y +
          ' ' +
          end.x +
          ' ' +
          end.y,
        class: 'wire preview',
      })
    }
    if (drag?.guideX != null)
      svg('line', hints, {
        x1: drag.guideX,
        x2: drag.guideX,
        y1: -y / k,
        y2: (heightPx - y) / k,
        class: 'guide',
      })
    if (drag?.guideY != null)
      svg('line', hints, {
        y1: drag.guideY,
        y2: drag.guideY,
        x1: -x / k,
        x2: (widthPx - x) / k,
        class: 'guide',
      })
    bounds = extent()
    const { left, top, width, height } = bounds
    map.setAttribute('viewBox', [left, top, width, height].join(' '))
    for (const n of list) {
      let m = mini.get(n.id)
      if (!m) {
        m = { el: svg('rect', miniNodes, { width: 192, height: 86, rx: 17, opacity: '.72' }) }
        mini.set(n.id, m)
      }
      if (m.x !== n.x) {
        m.el.setAttribute('x', n.x)
        m.x = n.x
      }
      if (m.y !== n.y) {
        m.el.setAttribute('y', n.y)
        m.y = n.y
      }
      if (m.type !== n.type) {
        m.el.setAttribute('fill', style(n.type).color)
        m.type = n.type
      }
    }
    for (const [id, m] of mini)
      if (!byId.has(id)) {
        m.el.remove()
        mini.delete(id)
      }

    $('#undo').disabled = !app.undo.length
    $('#redo').disabled = !app.redo.length
  }
  function extent() {
    const xs = graph().nodes.map((n) => n.x),
      ys = graph().nodes.map((n) => n.y)
    if (!xs.length) return { left: 0, top: 0, width: 800, height: 400 }
    return {
      left: Math.min(...xs) - 32,
      top: Math.min(...ys) - 36,
      width: Math.max(...xs) - Math.min(...xs) + 256,
      height: Math.max(...ys) - Math.min(...ys) + 158,
    }
  }
  const scaleElement = $('#scale')
  function transform() {
    world.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + k + ')'
    const text = Math.round(k * 100) + '%'
    if (scaleElement.textContent !== text) scaleElement.textContent = text
    if (cachedView) {
      view.setAttribute('x', -x / k)
      view.setAttribute('y', -y / k)
      view.setAttribute('width', cachedView.widthPx / k)
      view.setAttribute('height', cachedView.heightPx / k)
    }
  }
  function draw() {
    if (!frame) frame = requestAnimationFrame(render)
  }
  // Pan and zoom within the overscan margin only move a composited layer.
  // Recompute geometry on crossing that margin or when a gesture settles.
  function moveDraw() {
    clearTimeout(settle)
    settle = setTimeout(draw, 110)
    if (frame || panFrame) return
    panFrame = requestAnimationFrame(() => {
      panFrame = 0
      if (frame) return
      const v = cachedView
      if (!v) return render()
      const factor = k / v.k
      const left = x - v.x * factor,
        top = y - v.y * factor
      if (
        Math.max(
          Math.abs(left),
          Math.abs(top),
          Math.abs(left + (factor - 1) * v.widthPx),
          Math.abs(top + (factor - 1) * v.heightPx),
        ) > 56
      )
        return render()
      transform()
    })
  }
  function fit() {
    const b = extent()
    k = Math.max(0.18, Math.min(1.12, vp.clientWidth / b.width, (vp.clientHeight - 112) / b.height))
    x = vp.clientWidth / 2 - (b.left + b.width / 2) * k
    y = vp.clientHeight / 2 - (b.top + b.height / 2) * k - 10
    draw()
  }
  function zoom(factor, cx = vp.clientWidth / 2, cy = vp.clientHeight / 2) {
    const next = Math.min(2.5, Math.max(0.12, k * factor))
    x = cx - ((cx - x) * next) / k
    y = cy - ((cy - y) * next) / k
    k = next
    moveDraw()
  }
  function arrange() {
    const { levels, order } = compile(graph())
    app.change((g) => {
      const counts = new Map()
      for (const id of order) {
        const col = levels.get(id),
          row = counts.get(col) || 0
        counts.set(col, row + 1)
        Object.assign(node(id), { x: col * 272, y: row * 136 })
      }
      for (const n of g.nodes) n.y -= (counts.get(levels.get(n.id)) - 1) * 68
    })
    fit()
  }
  function connect(from, to, when = '') {
    if (!when && node(from)?.type === 'switch') {
      const list = Object.keys(branches(node(from)))
      when = list.find((v) => !graph().edges.some((e) => e.from === from && e.when === v)) || 'default'
    }
    if (
      !from ||
      !to ||
      !node(from) ||
      !node(to) ||
      from === to ||
      node(to)?.type === 'trigger' ||
      graph().edges.some((e) => e.from === from && e.to === to && (e.when || '') === when)
    )
      return
    app.change((g) => g.edges.push({ from, to, when }))
    setWire(null)
    select(to, false, false)
  }
  const distance = () => {
    const [a, b] = points.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  vp.onpointerdown = (e) => {
    if (e.button !== 0) return
    const target = e.target.closest('[data-node]'),
      id = target?.dataset.node,
      port = e.target.closest('.port'),
      edge = e.target.closest('[data-edge]'),
      targetNode = id && node(id)
    if (id && !targetNode) return
    if (edge) {
      const index = Number(edge.dataset.edge)
      if (!graph().edges[index] || paths.get(index)?.edge !== graph().edges[index]) return
    }
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    vp.setPointerCapture(e.pointerId)
    if (points.size === 2) {
      if (drag?.moved) app.commit(drag.original)
      pinch = distance()
      drag = null
      setWire(null)
      $('#selection').hidden = true
      return
    }
    if (edge) {
      app.change((g) => g.edges.splice(+edge.dataset.edge, 1))
      return
    }
    if (port?.classList.contains('out')) {
      setWire({ from: id, when: port.dataset.when })
      drag = { type: 'wire' }
      return
    }
    if (wire && id) {
      connect(wire.from, id, wire.when)
      return
    }
    if (wire) setWire(null)
    const p = point(e)
    if (id) {
      if (!selected.has(id) || e.shiftKey) select(id, e.shiftKey, false)
      const group = targetNode.group
      if (group && !e.altKey) for (const n of graph().nodes) if (n.group === group) selected.add(n.id)
      drag = {
        type: 'node',
        id,
        p,
        original: copy(graph()),
        items: [...selected].map(node).filter(Boolean).map((n) => copy(n)),
      }
    } else {
      if (!e.shiftKey) select(null, false, false)
      drag = { type: e.shiftKey || boxMode ? 'box' : 'pan', x, y, p, clientX: e.clientX, clientY: e.clientY }
    }
  }
  vp.onpointermove = (e) => {
    if (!points.has(e.pointerId)) return
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size === 2) {
      const d = distance(),
        [a, b] = points.values(),
        rect = vp.getBoundingClientRect()
      if (pinch > 0) zoom(d / pinch, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top)
      pinch = d
      return
    }
    if (!drag) return
    const p = point(e),
      dx = p.x - drag.p?.x,
      dy = p.y - drag.p?.y
    if (drag.type === 'wire') drag.target = p
    if (drag.type === 'pan') {
      x = drag.x + e.clientX - drag.clientX
      y = drag.y + e.clientY - drag.clientY
      moveDraw()
      return
    }
    if (drag.type === 'box') {
      const rect = $('#selection')
      rect.hidden = false
      Object.assign(rect.style, {
        left: Math.min(p.x, drag.p.x) * k + x + 'px',
        top: Math.min(p.y, drag.p.y) * k + y + 'px',
        width: Math.abs(dx) * k + 'px',
        height: Math.abs(dy) * k + 'px',
      })
    }
    if (drag.type === 'node' && Math.hypot(dx, dy) > 4) {
      drag.moved = true
      const pivot = drag.items.find((item) => item.id === drag.id)
      if (!pivot) return
      const px = pivot.x + dx,
        py = pivot.y + dy,
        threshold = Math.min(12, 5 / k)
      drag.guideX = null
      drag.guideY = null
      const byId = new Map()
      for (const n of graph().nodes) {
        byId.set(n.id, n)
        if (e.altKey || selected.has(n.id)) continue
        if (Math.abs(n.x - px) < threshold) drag.guideX = n.x
        if (Math.abs(n.y - py) < threshold) drag.guideY = n.y
      }
      const tx = (drag.guideX ?? Math.round(px / 8) * 8) - pivot.x,
        ty = (drag.guideY ?? Math.round(py / 8) * 8) - pivot.y
      for (const item of drag.items) {
        const n = byId.get(item.id)
        if (!n) {
          cancelGesture()
          draw()
          return
        }
        n.x = item.x + tx
        n.y = item.y + ty
      }
    }
    draw()
  }
  vp.onpointerup = (e) => {
    if (!points.delete(e.pointerId)) return
    if (!drag) return
    if (drag.type === 'wire') {
      const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-node]')?.dataset.node
      if (wire && id && id !== wire.from) connect(wire.from, id, wire.when)
    } else if (drag.type === 'box') {
      const p = point(e)
      for (const n of graph().nodes)
        if (
          n.x + 192 >= Math.min(p.x, drag.p.x) &&
          n.x <= Math.max(p.x, drag.p.x) &&
          n.y + 86 >= Math.min(p.y, drag.p.y) &&
          n.y <= Math.max(p.y, drag.p.y)
        )
          selected.add(n.id)
      $('#selection').hidden = true
      boxMode = false
      hint()
      app.inspect(false)
    } else if (drag.type === 'node') {
      if (drag.moved) app.commit(drag.original)
      else if (!e.shiftKey) select(drag.id)
    }
    drag = null
    draw()
  }
  vp.onpointercancel = vp.onlostpointercapture = (e) => {
    if (!points.delete(e.pointerId)) return
    if (drag?.moved) app.commit(drag.original)
    drag = null
    $('#selection').hidden = true
    setWire(null)
    draw()
  }
  vp.onwheel = (e) => {
    e.preventDefault()
    const b = vp.getBoundingClientRect()
    zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top)
  }
  vp.ondragover = (e) => e.preventDefault()
  vp.ondrop = (e) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('application/warmth-node')
    if (id) app.add(id, point(e))
  }
  map.onclick = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(map.getScreenCTM().inverse())
    x = vp.clientWidth / 2 - p.x * k
    y = vp.clientHeight / 2 - p.y * k
    draw()
  }
  new ResizeObserver(draw).observe(vp)
  return {
    draw,
    fit,
    restore,
    visibleArea,
    zoom,
    select,
    selected,
    node,
    arrange,
    connect,
    setWire,
    box() {
      boxMode = !boxMode
      hint()
    },
    group() {
      const items = [...selected].map(node).filter(Boolean)
      const first = items[0]?.group
      const group = items.length < 2 || (first && items.every((n) => n.group === first)) ? null : newId('g')
      app.change(() => {
        for (const n of items) n.group = group
      })
    },
    center: () => ({ x: (vp.clientWidth / 2 - x) / k - 96, y: (vp.clientHeight / 2 - y) / k - 43 }),
  }
}

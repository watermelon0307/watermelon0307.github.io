import {
  $,
  icon,
  modal,
  toast,
  dialog,
  range,
  buttons,
  select,
  download,
  esc,
  number,
  busy,
  tab,
} from './common.js'
import { current, attach, axis, reference } from './viewport.js'
import { setupCapture, closeCapture, openCapture } from './capture.js'

let source,
  initial,
  loading = false,
  playing = false,
  setTime
let workspace
// Keep one unsaved model in memory while references are changed.
export function resume() {
  if (!current() && workspace) loadModel(workspace)
}
function dbOp(action) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('warmth-oc-studio', 1)
    req.onupgradeneeded = () =>
      req.result.createObjectStore('versions', { keyPath: 'id', autoIncrement: true })
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('versions', 'readwrite')
      let result
      try {
        result = action(tx.objectStore('versions'))
      } catch (error) {
        db.close()
        reject(error)
        return
      }
      tx.oncomplete = () => {
        db.close()
        resolve(result.result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
export async function localAssets() {
  try {
    const versions = await dbOp((s) => s.getAll())
    // WebKit's private store can clone an ArrayBuffer but rejects Blob and File.
    for (const v of versions) {
      if (v.bytes) {
        v.blob = new Blob([v.bytes], { type: 'model/gltf-binary' })
        delete v.bytes
      }
    }
    return versions.reverse()
  } catch {
    toast('瀏覽器未開放本機儲存')
    return []
  }
}
export const deleteLocal = (id) => dbOp((s) => s.delete(id))
const scroll = document.querySelector('#editor .scroll')
const links = Array.from($('modelSections').children)
function markSection() {
  if ($('editor').hidden || $('modelSections').hidden) return
  const y = scroll.getBoundingClientRect().top + 22
  const end = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2
  const active = links
    .filter((link) => !link.hidden && (end || $(link.dataset.section).getBoundingClientRect().top <= y))
    .at(-1)
  links.forEach((link) => link.setAttribute('aria-current', link === active ? 'location' : 'false'))
}
scroll.onscroll = markSection
for (const button of links) {
  button.onclick = () => {
    const section = $(button.dataset.section)
    scroll.scrollTop += section.getBoundingClientRect().top - scroll.getBoundingClientRect().top
    section.querySelector('select,button,input')?.focus({ preventScroll: true })
  }
}
function modelSummary(obj) {
  $('editor').classList.toggle('loaded', !!obj)
  $('limits').hidden = $('browseModels').hidden = !!obj
  $('metadata').hidden = $('modelSections').hidden = !obj
  if (!obj) return
  const stats = [
    ['面數', obj.triangles],
    ['部件', obj.parts.length],
    ['骨骼', obj.bones],
    ['形態鍵', obj.shapeCount],
  ]
  $('metadata').innerHTML = stats.map(([label, n]) => `<span>${label}<b>${number(n)}</b></span>`).join('')
  for (const link of links) link.hidden = $(link.dataset.section).hidden
  markSection()
}
function controls(obj) {
  const s = obj.state()
  for (const id of ['modelTools', 'editActions', 'parts']) $(id).hidden = false
  buttons('shading', (i) => {
    select('shading', i)
    obj.shade(i)
  })
  select('shading', s.mode)
  $('outline').checked = s.outline
  $('outline').onchange = (e) => obj.outline(e.target.checked)
  const parts = $('parts')
  parts.innerHTML = `<h2>${icon('layers')}部件與材質</h2><select id="part" aria-label="選擇部件">${obj.parts.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('')}</select><div id="material"></div>`
  function material() {
    const i = +$('part').value,
      root = $('material'),
      v = obj.state().parts[i]
    const update = () => obj.update(i, v)
    root.innerHTML = `<label class="row">顯示部件<input id="visible" type="checkbox"></label><label class="row">材質色彩<input id="tint" type="color"></label>`
    $('visible').checked = v.visible
    $('visible').onchange = (e) => {
      v.visible = e.target.checked
      update()
    }
    $('tint').value = v.color
    $('tint').oninput = (e) => {
      v.color = e.target.value
      update()
    }
    for (const [key, label] of [
      ['metalness', '金屬度'],
      ['roughness', '粗糙度'],
      ['opacity', '不透明度'],
    ]) {
      if (v[key] == null) continue
      range(root, key, label, 0, 100, Math.round(v[key] * 100), '%', (n) => {
        v[key] = n / 100
        update()
      })
    }
  }
  $('part').onchange = material
  material()
  const shapes = $('morphs')
  shapes.hidden = !obj.shapeCount
  shapes.innerHTML = '<h2>' + icon('smile') + '表情與形態鍵</h2>'
  obj.shapes.forEach(
    (shape, i) =>
      shape.available !== false &&
      range(shapes, 'morph' + i, shape.name, 0, 100, Math.round(shape.get() * 100), '%', (v) =>
        obj.shape(i, v / 100),
      ),
  )
  const skeleton = $('skeleton')
  skeleton.hidden = !obj.joints.length
  skeleton.innerHTML =
    '<h2>' +
    icon('bone') +
    '骨骼姿勢</h2><select id="joint" aria-label="選擇骨骼">' +
    obj.joints.map((j, i) => '<option value="' + i + '">' + esc(j.name) + '</option>').join('') +
    '</select><div id="pose"></div><p>相對於初始姿勢旋轉。動畫播放時會覆寫相同骨骼，請先將動作切回靜止。</p>'
  function joint() {
    if (!obj.joints.length) return
    const i = +$('joint').value
    const values = [...obj.joints[i].angles]
    $('pose').replaceChildren()
    for (let k = 0; k < 3; k++)
      range($('pose'), 'joint' + k, 'XYZ'[k] + ' 軸', -180, 180, values[k], '°', (v) => {
        values[k] = v
        obj.pose(i, values)
      })
  }
  $('joint').onchange = joint
  joint()
  const animation = $('animation')
  animation.hidden = !obj.animations.length
  playing = false
  animation.innerHTML = `<h2>${icon('activity')}動作與時間軸</h2><select id="clip" aria-label="動作"><option value="-1">靜止</option>${obj.animations.map((a, i) => `<option value="${i}">${esc(a.name || '動畫 ' + (i + 1))}</option>`).join('')}</select><div id="timeline"></div>`
  function timeline(i, time = 0) {
    const root = $('timeline')
    root.replaceChildren()
    playing = false
    setTime = null
    if (i < 0) return
    root.innerHTML = '<button class="wide" id="play">' + icon('play') + '播放</button>'
    $('play').onclick = () => {
      playing = !playing
      obj.play(playing)
      $('play').innerHTML = playing ? icon('pause') + '暫停' : icon('play') + '播放'
    }
    setTime = range(
      root,
      'time',
      '時間軸',
      0,
      obj.animations[i].duration,
      time,
      ' s',
      (v) => obj.seek(v),
      0.01,
    )
  }
  $('clip').value = s.clip
  $('clip').onchange = () => {
    const i = +$('clip').value
    obj.animate(i, false)
    timeline(i)
  }
  timeline(s.clip, s.time)
  modelSummary(obj)
  $('addAvatar').hidden = obj.kind !== 'VRM' || !window.YWAvatars || !!source.avatar
  $('addAvatar').onclick = () => {
    modal(
      '加入餘溫形象',
      '<p>將 VRM 原始檔存入這個瀏覽器的「我的 VRM」，不包含工作室編輯參數。可在同一網站的「形象」頁綁定聊天角色。</p><button id="storeAvatar" class="primary">加入我的 VRM</button>',
    )
    $('storeAvatar').onclick = async (e) => {
      e.target.disabled = true
      try {
        const meta = await window.YWAvatars.importVRM(new File([source.blob], source.name + '.vrm'))
        source.avatar = meta.id
        $('addAvatar').hidden = true
        dialog.close()
        toast('已加入「我的 VRM」')
      } catch (err) {
        toast(err.message)
        e.target.disabled = false
      }
    }
  }
  $('restore').onclick = () => {
    obj.restore(initial)
    obj.faceMap = { ...source.faceMap }
    obj.handMap = { ...source.handMap }
    controls(obj)
    toast('已還原載入時的狀態')
  }
}
document.addEventListener('reference-change', () => {
  modelSummary(null)
  for (const id of ['modelTools', 'editActions', 'parts', 'morphs', 'animation', 'skeleton'])
    $(id).hidden = true
  if (current() && source)
    workspace = {
      ...source,
      state: current().state(),
      faceMap: current().faceMap,
      handMap: current().handMap,
    }
  source = null
})
export async function loadModel(item) {
  if (loading) return
  const capture = !$('capturePanel').hidden
  closeCapture()
  loading = true
  dialog.close()
  busy('正在讀取模型…')
  try {
    if (!item.blob || item.blob.size > 150 * 1024 ** 2) throw Error('請使用 150 MB 以內的模型')
    const { openModel } = await import('./renderer.min.js?v=5')
    const obj = await openModel(item.blob, axis, (t) => setTime?.(t))
    obj.faceMap = { ...item.faceMap }
    obj.handMap = { ...item.handMap }
    if (item.state) obj.restore(item.state)
    attach(obj, item.name)
    if (item.draft) $('tag').textContent = '幾何草稿'
    workspace = null
    source = item
    initial = obj.state()
    controls(obj)
    tab(true)
    scroll.scrollTop = 0
    markSection()
    if (item.draft) $('metadata').insertAdjacentHTML('beforeend', '<small>實驗性幾何，未精修</small>')
    if (innerWidth <= 760) document.querySelector('main').classList.remove('showLeft')
  } catch (e) {
    toast('載入失敗 · ' + e.message)
  } finally {
    loading = false
    busy()
    if (capture) openCapture()
  }
}
setupCapture({ current, loadModel, refresh: controls, loading: () => loading })
$('import').onclick = () => $('modelFile').click()
$('browseModels').onclick = () => $('assets').click()
function importFile(file) {
  if (!file) return
  // iOS and Android file providers may use a generic MIME type or no suffix.
  // The loader checks the binary header, JSON and embedded resources locally.
  if (file.size < 20) return toast('檔案不完整，請選擇已下載的 VRM 或 GLB')
  loadModel({ name: file.name.replace(/\.(glb|vrm)$/i, '') || '我的角色', blob: file })
}
$('import').ondragover = (event) => {
  event.preventDefault()
  $('import').classList.add('over')
}
$('import').ondragleave = () => $('import').classList.remove('over')
$('import').ondrop = (event) => {
  event.preventDefault()
  $('import').classList.remove('over')
  importFile(event.dataTransfer.files[0])
}
$('modelFile').onchange = (e) => {
  importFile(e.target.files[0])
  e.target.value = ''
}
$('save').onclick = () => {
  const obj = current()
  if (!obj) return
  modal(
    '儲存新版本',
    `<input id="version" aria-label="版本名稱" maxlength="64" value="${esc(source.name)}"><p>將原始模型與編輯參數另存於此瀏覽器，可隨時從「我的資產」開啟舊版本。</p><button class="primary" id="saveNow">儲存</button>`,
  )
  $('saveNow').onclick = async (e) => {
    const name = $('version').value.trim()
    if (!name) {
      toast('請輸入版本名稱')
      return
    }
    e.target.disabled = true
    try {
      const c = document.createElement('canvas'),
        thumb = document.createElement('canvas')
      obj.capture(c)
      thumb.width = 120
      thumb.height = Math.round((120 * c.height) / c.width)
      thumb.getContext('2d').drawImage(c, 0, 0, 120, thumb.height)
      const version = {
        name,
        created: Date.now(),
        thumb: thumb.toDataURL('image/webp'),
        state: obj.state(),
        faceMap: obj.faceMap,
        handMap: obj.handMap,
        kind: source.draft ? '幾何草稿' : obj.kind,
        draft: source.draft,
        job: source.job,
      }
      const { blob } = source
      try {
        await dbOp((s) => s.add({ ...version, blob }))
      } catch (error) {
        if (!['DataCloneError', 'UnknownError'].includes(error?.name)) throw error
        const bytes = await blob.arrayBuffer()
        await dbOp((s) => s.add({ ...version, bytes }))
      }
      dialog.close()
      toast('已儲存至我的資產')
    } catch {
      toast('無法儲存，請檢查瀏覽器空間')
      e.target.disabled = false
    }
  }
}
$('export').onclick = () => {
  const obj = current()
  if (!obj) return
  const formats = obj.kind === 'VRM' ? ['OBJ'] : ['GLB', 'GLTF', 'OBJ']
  modal(
    '匯出模型',
    `<p>原檔保留所有原始資料。編輯版使用目前可見部件，場景燈光、描邊與預覽著色不寫入模型。OBJ 僅輸出目前姿勢的幾何。</p><select id="output" aria-label="匯出格式"><option value="original">${obj.kind} 原始檔</option>${formats.map((f) => '<option>' + f + '</option>').join('')}</select><button class="primary" id="download">下載模型</button>`,
  )
  if (formats.includes($('format').value)) $('output').value = $('format').value
  $('download').onclick = async (e) => {
    const fmt = $('output').value,
      raw = fmt === 'original'
    e.target.disabled = true
    try {
      const blob = raw ? source.blob : await obj.export(fmt)
      download(blob, source.name + '.' + (raw ? obj.kind : fmt).toLowerCase())
      dialog.close()
    } catch (err) {
      toast('匯出失敗 · ' + err.message)
    } finally {
      e.target.disabled = false
    }
  }
}
export function example() {
  dialog.close()
  tab(false)
  document.querySelector('main').classList.remove('showLeft')
  document.dispatchEvent(new Event('reference-change'))
  reference()
}

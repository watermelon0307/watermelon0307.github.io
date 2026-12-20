import { $, icon, buttons, select, toast, esc } from './common.js'
import { reference } from './viewport.js'
let index = 0,
  mode = 0
const names = ['正面', '左側', '背面', '右側'],
  slots = []
const input = $('file')
export const count = () => [1, 3, 4][mode]
export const pictures = () =>
  Array.from({ length: count() }, (_, i) => slots[i]?.processed || slots[i]?.original)
export const modeName = () => $('modes').children[mode].textContent
export const projectName = () => slots[0]?.name || '未命名角色'
export const palette = () => slots[0]?.colors || []
function draw() {
  $('uploads').innerHTML = names
    .slice(0, count())
    .map((label, i) => {
      const slot = slots[i]
      const content = slot
        ? `<img src="${slot.url}" alt="${esc(slot.name)}"><span>${mode === 0 ? '替換圖片' : label}</span>`
        : mode === 0
          ? `<span class="uploadIcon">${icon('image-up')}</span><b>點擊上傳<span> 或拖曳立繪至此</span></b><small>PNG · JPG · WEBP  /  上限 12 MB</small>`
          : icon('plus') + label
      return `<div class="slot"><button class="drop" title="點擊或拖曳上傳${label}圖片，最多 12 MB">${content}</button>${slot ? '<button class="icon remove" title="移除' + label + '">' + icon('x') + '</button>' : ''}</div>`
    })
    .join('')
  document.querySelectorAll('.slot').forEach((el, i) => {
    const drop = el.firstElementChild
    drop.onclick = () => {
      index = i
      input.multiple = !!mode
      input.click()
    }
    drop.ondragover = (e) => {
      e.preventDefault()
      drop.classList.add('over')
    }
    drop.ondragleave = () => drop.classList.remove('over')
    drop.ondrop = (e) => {
      e.preventDefault()
      drop.classList.remove('over')
      load(e.dataTransfer.files, i)
    }
    const remove = el.querySelector('.remove')
    if (remove)
      remove.onclick = () => {
        URL.revokeObjectURL(slots[i].url)
        slots[i] = null
        refresh()
      }
  })
  const a = $('analysis')
  a.hidden = !slots[0]
  if (slots[0]) {
    const s = slots[0]
    a.innerHTML = `${s.size} ${s.colors.map((c) => '<span title="' + c + '" style="background:' + c + '"></span>').join('')}<button id="removeBg">${s.processed ? '還原背景' : '純色去背'}</button>`
    $('removeBg').onclick = processBackground
  }
  document.dispatchEvent(new Event('reference-change'))
}
function refresh() {
  draw()
  if (slots[0])
    reference(
      Array.from({ length: count() }, (_, i) => slots[i]?.url),
      projectName(),
      slots.map((item) => item?.sample),
    )
  else reference()
}
function choose(i) {
  mode = i
  select('modes', mode)
  refresh()
}
buttons('modes', choose)
input.onchange = () => {
  load([...input.files], index)
  input.value = ''
}
document.addEventListener('paste', (e) => {
  // Firefox can dispatch paste on the previously selected checkbox even
  // after focus has moved. Only defer to controls that accept text.
  const focused = document.activeElement
  if (
    $('creation').hidden ||
    !$('capturePanel').hidden ||
    document.querySelector('dialog').open ||
    focused?.isContentEditable ||
    focused?.matches('textarea, input:not([type=checkbox], [type=range], [type=color])')
  )
    return
  const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'))
  if (!files.length) return
  const i = pictures().findIndex((p) => !p)
  if (i < 0) return toast('參考圖已填滿，點擊圖片即可替換')
  e.preventDefault()
  load(files, i)
})
function colors(bitmap) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, 96, 96)
  const data = ctx.getImageData(0, 0, 96, 96).data,
    hist = new Map()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 120) continue
    const col = Array.from(data.slice(i, i + 3), (v) => Math.floor(v / 32) * 32 + 16)
    const key = '#' + col.map((v) => v.toString(16)).join('')
    hist.set(key, 1 + (hist.get(key) || 0))
  }
  return [...hist]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k]) => k)
}
async function read(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 ** 2)
    throw Error('請選擇 12 MB 以內的 PNG、JPG 或 WEBP')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('無法讀取圖片')
  })
  try {
    const { width: w, height: h } = bitmap
    if (w * h > 24000000 || Math.min(w, h) < 32) throw Error('圖片需至少 32 × 32，且小於 2,400 萬像素')
    return {
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 64),
      original: file,
      url: URL.createObjectURL(file),
      size: w + '×' + h,
      colors: colors(bitmap),
    }
  } finally {
    bitmap.close()
  }
}
async function load(files, i, sample = false) {
  try {
    if (files.length > count() - i) throw Error('此模式最多還可放 ' + (count() - i) + ' 張圖片')
    for (const file of files) {
      const slot = await read(file)
      slot.sample = sample
      if (slots[i]) URL.revokeObjectURL(slots[i].url)
      slots[i++] = slot
    }
  } catch (e) {
    toast(e.message)
  }
  refresh()
}
$('sample').onclick = async () => {
  try {
    const files = await Promise.all(
      ['front', 'side', 'back'].slice(0, count()).map(
        async (n) =>
          new File([await (await fetch('art/' + n + '.webp')).blob()], '夜羽.webp', {
            type: 'image/webp',
          }),
      ),
    )
    await load(files, 0, true)
    if (mode === 2) toast('範例只有三視圖，請另補右側圖片')
  } catch {
    toast('範例載入失敗')
  }
}
// Only remove near-uniform pixels connected to a border. Never overwrite the source.
async function removeBackground(file) {
  const bitmap = await createImageBitmap(file)
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d')
  const scale = Math.min(1, 2500 / Math.max(bitmap.width, bitmap.height))
  const w = (c.width = Math.round(bitmap.width * scale)),
    h = (c.height = Math.round(bitmap.height * scale))
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const image = ctx.getImageData(0, 0, w, h),
    d = image.data
  const queue = new Uint32Array(w * h)
  let head = 0,
    tail = 0
  const ref = d.slice(0, 4)
  if (ref[3] < 30) return file
  function add(j) {
    const i = j * 4
    if (
      !d[i + 3] ||
      Math.max(Math.abs(d[i] - ref[0]), Math.abs(d[i + 1] - ref[1]), Math.abs(d[i + 2] - ref[2])) > 34
    )
      return
    d[i + 3] = 0
    queue[tail++] = j
  }
  for (let i = 0; i < w; i++) {
    add(i)
    add(w * (h - 1) + i)
  }
  for (let y = 0; y < h; y++) {
    add(y * w)
    add(y * w + w - 1)
  }
  while (head < tail) {
    const i = queue[head++]
    if (i % w) add(i - 1)
    if (i % w < w - 1) add(i + 1)
    if (i >= w) add(i - w)
    if (i < w * (h - 1)) add(i + w)
  }
  if (tail > w * h * 0.99) throw Error('無法區分背景與角色，已保留原圖')
  ctx.putImageData(image, 0, 0)
  const data = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
  if (!data || data.size > 12 * 1024 ** 2) throw Error('去背結果過大，請縮小原圖')
  return new File([data], 'cutout.png', { type: 'image/png' })
}
async function processBackground() {
  const list = slots.slice(0, count()).filter(Boolean)
  const undo = list[0].processed
  $('removeBg').disabled = true
  try {
    const results = []
    for (const s of list) results.push(undo ? null : await removeBackground(s.original))
    if (results.every((f, i) => f === list[i].original)) {
      toast('圖片邊角已透明，已保留原圖')
      return
    }
    list.forEach((s, i) => {
      URL.revokeObjectURL(s.url)
      s.processed = results[i]
      s.url = URL.createObjectURL(s.processed || s.original)
    })
  } catch (e) {
    toast(e.message)
  }
  refresh()
}
draw()

// WebP is supported by the editor. Tripo's upload endpoint accepts JPEG/PNG.
// Re-encode only after confirmation to remove EXIF and keep each upload bounded.
export async function uploadPng(file) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  try {
    let scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height))
    for (let i = 0; i < 4; i++) {
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      if (Math.min(canvas.width, canvas.height) < 32) break
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (png && png.size <= 8 * 1024 ** 2) return png
      scale *= 0.78
    }
    throw Error('圖片比例或大小不適合上傳，請調整後再試')
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}

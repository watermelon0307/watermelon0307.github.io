import { nativeDownload } from './app-host.js'
export const $ = (id) => document.getElementById(id)
export const icon = (id) => `<svg aria-hidden="true"><use href="icons.svg?v=5#${id}"/></svg>`
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export const number = (n) => n.toLocaleString('en-US')
export const select = (id, n) =>
  Array.from($(id).children).forEach((b, i) => {
    b.classList.toggle('active', i === n)
    b.setAttribute('aria-pressed', String(i === n))
  })
export function buttons(id, action) {
  Array.from($(id).children).forEach((el, i) => (el.onclick = () => action(i)))
}
export const dialog = document.querySelector('dialog')
export function modal(title, body) {
  document.dispatchEvent(new Event('studio-dialog'))
  document.querySelector('.modalTitle h2').textContent = title
  $('content').innerHTML = body
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
let timeout
export function toast(s) {
  clearTimeout(timeout)
  const el = $('toast')
  if (dialog.open) dialog.append(el)
  else document.body.append(el)
  el.hidden = false
  el.textContent = s
  timeout = setTimeout(() => (el.hidden = true), 3400)
}
export function range(root, id, title, min, max, value, unit, fn, step = 1) {
  const label = document.createElement('label')
  label.className = 'range'
  label.innerHTML = `<span class="row">${esc(title)}<output></output></span><input aria-label="${esc(title)}" id="${id}" type="range" min="${min}" max="${max}" step="${step}">`
  root.append(label)
  const input = $(id)
  const set = (v) => {
    input.value = v
    input.style.setProperty('--pct', ((+input.value - min) / (max - min)) * 100 + '%')
    label.querySelector('output').textContent = input.value + unit
  }
  set(value)
  input.oninput = () => {
    set(input.value)
    fn(+input.value)
  }
  return set
}
export function download(blob, name) {
  if (nativeDownload(blob, name, toast, fileData)) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function busy(s = '') {
  $('busy').hidden = !s
  $('busy').textContent = s
}
export function fileData(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('讀取檔案失敗'))
    r.readAsDataURL(file)
  })
}
export function tab(editor) {
  document.dispatchEvent(new Event('studio-tab'))
  $('creation').hidden = editor
  $('editor').hidden = !editor
  const m = document.querySelector('main')
  m.classList.remove('hideLeft', 'focus', 'showRight')
  if (innerWidth <= 760) m.classList.add('showLeft')
}

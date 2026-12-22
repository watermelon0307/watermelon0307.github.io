// Optional bridge to the same-origin avatar sheet. A normal web tab always
// keeps its own file downloads, history, and editing workspace.
function host() {
  try {
    return window.frameElement?.ocStudioHost
  } catch {
    return null
  }
}

let exporting = false

export function mountInApp(icon, toast, dialog, download) {
  const sheet = host()
  if (!sheet) return
  const back = document.createElement('button')
  back.type = 'button'
  back.id = 'returnAvatar'
  back.innerHTML = icon('chevron-left') + '返回形象'
  back.onclick = () => sheet.close()
  document.querySelector('header .brand').replaceChildren(back)
  if (window.top.Capacitor?.isNativePlatform?.()) {
    const sample = document.querySelector('#vrmExample a[download]')
    sample.addEventListener('click', async (event) => {
      event.preventDefault()
      if (sample.ariaBusy === 'true' || exporting) return
      sample.ariaBusy = 'true'
      try {
        const response = await fetch(sample.href)
        if (!response.ok) throw Error()
        const file = await response.blob()
        if ((await file.slice(0, 4).text()) !== 'glTF') throw Error()
        if (sheet.active()) download(file, sample.download)
      } catch {
        toast('無法載入星芋範例，請稍後再試。')
      } finally {
        sample.ariaBusy = 'false'
      }
    })
    // The desktop setup guide opens in a browser. Never pass an internal
    // URL, a model identifier or connection parameters to that browser.
    document.addEventListener('click', (event) => {
      const guide = event.target.closest?.('a[target="_blank"]')
      if (!guide || guide.pathname !== new URL('./bridge.html', location.href).pathname) return
      guide.rel = 'noopener noreferrer'
      guide.href =
        'https://watermelon0307.github.io/oc-studio/bridge.html?v=3' +
        (guide.hash === '#desktop' ? '#desktop' : '')
    })
  }
  sheet.ready({
    suspend() {
      document.documentElement.setAttribute('data-oc-paused', '')
      window.dispatchEvent(new Event('oc-studio-suspend'))
    },
    resume() {
      document.documentElement.removeAttribute('data-oc-paused')
    },
    back() {
      if (dialog.open) {
        dialog.close()
        return true
      }
      if (exporting) {
        toast('請等檔案處理完再返回。')
        return true
      }
      if (document.querySelector('#recordMotion[aria-pressed="true"]')) {
        toast('錄製中。請先按「完成」保留動作，或停止錄製。')
        return true
      }
      return false
    },
  })
}

// Avoid giving native storage paths control characters, separators, or a
// 300 MB data URL. Each chunk is independently decoded by the plugin.
export function deviceName(name) {
  const leaf = String(name).split(/[\\/]/).pop().normalize('NFC')
  const ext = leaf.match(/\.[a-z0-9]{1,10}$/i)?.[0] || ''
  const base = leaf
    .slice(0, leaf.length - ext.length)
    .replace(/[\x00-\x1f\x7f<>:"|?*\u202a-\u202e\u2066-\u2069]/g, '_')
    .trim()
    .replace(/^\.+|\.+$/g, '')
  return (Array.from(base).slice(0, 54).join('') || 'OC-Studio') + ext
}

export async function writeForShare(fs, path, blob, read, active) {
  if (!blob.size) throw Error('empty')
  const chunk = 384 * 1024
  const target = { directory: 'CACHE', path }
  let uri
  for (let start = 0; start < blob.size; start += chunk) {
    if (!active()) throw Error('cancelled')
    const block = await read(blob.slice(start, start + chunk))
    if (!active()) throw Error('cancelled')
    const data = block.slice(block.indexOf(',') + 1)
    if (!start) {
      const first = await fs.writeFile({ ...target, data, recursive: true })
      uri = first.uri
      if (!uri?.startsWith('file://')) throw Error('no local file')
    } else {
      await fs.appendFile({ ...target, data })
    }
  }
  if (!active()) throw Error('cancelled')
  return uri
}

export function nativeDownload(blob, filename, toast, read) {
  const sheet = host()
  if (!sheet) return false
  const cap = window.top.Capacitor
  if (!cap?.isNativePlatform?.()) return false
  if (exporting) {
    toast('正在準備上一個檔案。')
    return true
  }
  const plugin = (name) => cap.Plugins?.[name] || cap.registerPlugin?.(name)
  const fs = plugin('Filesystem'),
    share = plugin('Share')
  if (!fs?.writeFile || !share?.share) {
    toast('此 App 缺少儲存功能。可先儲存本機版本，更新 App 後再下載。')
    return true
  }
  const name = deviceName(filename)
  const folder = 'oc-studio-' + Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-')
  const path = folder + '/' + name
  const clear = () => fs.rmdir({ path: folder, directory: 'CACHE', recursive: true }).catch(() => {})
  exporting = true
  queueMicrotask(() => toast('正在準備檔案，請在系統選單選擇儲存位置。'))
  writeForShare(fs, path, blob, read, () => sheet.active())
    .then((uri) => {
      if (!sheet.active()) throw Error('cancelled')
      return share.share({ files: [uri], title: name, dialogTitle: '儲存角色或動作' })
    })
    .then(() => sheet.releaseAfterShare(fs, folder))
    .catch((error) => {
      clear()
      if (sheet.active())
        toast(
          /cancel|abort/i.test(error?.message || '')
            ? '已取消儲存'
            : '無法儲存，請確認剩餘空間或先儲存本機版本。',
        )
    })
    .finally(() => {
      exporting = false
    })
  return true
}

import { $, buttons, dialog, download, icon, modal, select, toast } from './common.js'
import { artworkLighting } from './scene.js'
import { drawArtwork } from './illustration.js'

// Freeze one frame, including animated models, so both PNG options use the same pose.
export async function photograph(model, bounds) {
  const name = $('name').textContent
  const layer = document.createElement('canvas')
  try {
    if (model) model.capture(layer)
    else {
      const image = $('figure')
      await image.decode()
      if (image.hidden) return
      const viewport = $('surface')
      const factor = Math.min(2, 3200 / Math.max(viewport.clientWidth, viewport.clientHeight))
      layer.width = Math.round(viewport.clientWidth * factor)
      layer.height = Math.round(viewport.clientHeight * factor)
      const ctx = layer.getContext('2d')
      ctx.scale(factor, factor)
      drawArtwork(ctx, image, bounds(), artworkLighting())
    }
    if (!layer.width || !layer.height) throw Error()
    modal(
      '拍攝角色',
      '<div class="photo"><canvas id="preview" aria-label="PNG 取景預覽"></canvas></div>' +
        '<div class="tabs" role="group" aria-label="照片背景" id="photoStyle"><button>包含場景</button><button>透明背景</button></div>' +
        '<div id="photoSize">PNG　' +
        layer.width +
        ' × ' +
        layer.height +
        ' px</div>' +
        '<button class="primary" id="shoot">' +
        icon('download') +
        '下載 PNG</button>',
    )
    const canvas = $('preview')
    canvas.width = layer.width
    canvas.height = layer.height
    const ctx = canvas.getContext('2d')
    const paint = (i) => {
      select('photoStyle', i)
      ctx.clearRect(0, 0, layer.width, layer.height)
      if (i === 0) {
        for (const id of ['environment', 'stage']) ctx.drawImage($(id), 0, 0, layer.width, layer.height)
      }
      ctx.drawImage(layer, 0, 0)
    }
    buttons('photoStyle', paint)
    paint(0)
    $('shoot').onclick = (event) => {
      const button = event.currentTarget
      button.disabled = true
      canvas.toBlob((blob) => {
        button.disabled = false
        if (!dialog.open || !button.isConnected) return
        if (!blob) return toast('無法匯出圖片')
        download(blob, name + '.png')
        dialog.close()
      }, 'image/png')
    }
    dialog.addEventListener(
      'close',
      () => {
        layer.width = canvas.width = 0
      },
      { once: true },
    )
  } catch {
    toast('無法拍攝，請等角色載入後再試')
  }
}

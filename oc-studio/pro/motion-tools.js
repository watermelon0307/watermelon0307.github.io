import { download, toast } from '../common.js'

// This picker deliberately has no accept filter. Files uses generic bytes
// for both VRM and VRMA on systems without a registered document type.
export function motionTools(root, model, prefix, opened, ready = () => true) {
  root.replaceChildren()
  root.hidden = model.kind !== 'VRM'
  if (root.hidden) return () => {}
  const picker = document.createElement('input')
  picker.hidden = true
  picker.type = 'file'
  picker.id = prefix + 'MotionFile'
  const load = document.createElement('button')
  load.id = prefix + 'LoadMotion'
  load.className = 'wide beforeLive'
  load.textContent = '匯入 VRMA'
  const save = document.createElement('button')
  save.id = prefix + 'SaveMotion'
  save.className = 'wide'
  save.textContent = '下載 VRMA'
  const info = document.createElement('p')
  const line = document.createElement('div')
  line.className = 'vrmaButtons'
  line.append(load, save)
  root.append(line, info, picker)
  let waiting = false
  function update() {
    save.disabled = model.selectedClip() < model.embedded
    load.disabled = waiting || !ready()
    info.textContent = waiting
      ? '正在讀取動作…'
      : save.disabled
        ? '選擇一段工作室動作即可下載。可匯入 VRMA 的第一段動作，最長 180 秒。'
        : '動作檔包含相容的骨骼旋轉、髖部位移與表情。眼球視線會合併。保留頭部和下顎位移請儲存本機版本。'
  }
  load.onclick = () => {
    if (!waiting && ready()) picker.click()
  }
  picker.onchange = async () => {
    const file = picker.files?.[0]
    picker.value = ''
    if (!file || waiting || !ready()) return
    waiting = true
    update()
    try {
      const { index, unbound } = await model.importMotion(file)
      if (!ready() || !picker.isConnected) return
      model.animate(index, true)
      opened()
      toast('已加入動作。' + (unbound ? unbound + ' 個表情或視線未匹配。' : '') + '儲存新版本即可保留。')
    } catch (e) {
      toast('無法匯入動作 · ' + String(e.message || '請使用 VRMA 檔案').slice(0, 115))
    } finally {
      waiting = false
      update()
    }
  }
  save.onclick = () => {
    try {
      download(model.motionFile(), model.sourceName + '-motion-' + (model.selectedClip() + 1) + '.vrma')
    } catch (e) {
      toast('匯出動作失敗 · ' + e.message)
    }
  }
  update()
  return update
}

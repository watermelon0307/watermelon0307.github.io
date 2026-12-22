import { $, toast, download } from '../common.js'
import { steps } from './calibration.ts'
import { emptyPose, limit } from './types.ts'

export function setupWizard(r) {
  let step = 0,
    done = false,
    completed = false,
    frame = 0,
    saved,
    remove = false,
    message = ''
  const next = $('calStart'),
    back = $('calPrev'),
    skip = $('calSkip')
  function settings() {
    $('profileList').replaceChildren(...r.store.entries.map((p, i) => new Option(p.label, i)))
    $('profileList').value = r.store.entries.indexOf(r.profile)
    $('profileName').value = r.profile.label
    $('profileNote').textContent = r.stored ? '本機 · 此角色與目前影像來源' : '目前設定尚未寫入裝置'
    remove = false
    $('dropProfile').setAttribute('aria-label', '移除目前設定檔')
  }
  function action(fn) {
    try {
      fn()
      r.reloadProfile()
      settings()
    } catch (e) {
      toast(e.message)
    }
  }
  function name() {
    const label = $('profileName').value.trim()
    if (!label) throw Error('請填寫設定檔名稱')
    r.store.rename(label)
    r.stored = true
    settings()
  }
  $('saveProfile').onclick = () => {
    try {
      name()
      toast('已在本機儲存個人設定')
    } catch (e) {
      toast(e.message)
    }
  }
  $('profileList').onchange = (e) => action(() => r.store.select(+e.target.value))
  $('addProfile').onclick = () =>
    action(() => {
      let i = 1
      while (r.store.entries.some((p) => p.label === '使用者 ' + i)) i++
      r.store.add('使用者 ' + i)
      $('profileName').focus()
    })
  $('dropProfile').onclick = () => {
    if (!remove) {
      remove = true
      $('profileNote').textContent = '再次點垃圾桶移除「' + r.profile.label + '」的本機設定。'
      $('dropProfile').setAttribute('aria-label', '確認移除')
      return
    }
    action(() => r.store.remove())
  }
  $('saveProfileFile').onclick = () =>
    download(
      new Blob([r.store.export()], { type: 'application/json' }),
      'face-studio-' + r.profile.label.replace(/[^\p{L}\p{N}-]/gu, '_') + '.json',
    )
  $('openProfile').onclick = () => $('profileFile').click()
  $('profileFile').onchange = async (e) => {
    const file = e.target.files[0],
      store = r.store
    e.target.value = ''
    if (!file) return
    if (file.size > 1024 * 1024) return toast('設定檔過大')
    try {
      const obj = JSON.parse(await file.text())
      if (store !== r.store || r.tracking) return
      if (store.entries.some((p) => p.label === obj.label))
        obj.label = String(obj.label).slice(0, 22) + ' · 匯入 ' + (store.entries.length + 1)
      action(() => store.add(obj.label, obj))
    } catch {
      toast('無法讀取設定檔 JSON')
    }
  }
  function ready() {
    if (!r.tracking || !r.engine.live) return false
    if (r.external) return true
    return r.engine.quality >= 0.43 && (!Number.isFinite(r.light) || (r.light >= 28 && r.light <= 244))
  }
  function prompt() {
    if (r.engine.calibration.active) return
    let text = message
    if (step === 0) {
      next.textContent = r.tracking ? '下一步 · 中性表情' : '開啟攝影機'
      next.disabled = r.tracking ? !ready() : !r.faceAvailable
      text = !r.faceAvailable
        ? '尚未綁定可用的臉部模型。'
        : !r.tracking
          ? '請先選好裝置，或在「連線」接收外部資料。'
          : !r.engine.live
            ? '等待正臉入鏡。'
            : r.external
              ? '已收到外部訊號。外部來源不傳影像，無亮度資料。'
              : r.engine.quality < 0.43
                ? '請稍微靠近鏡頭，保持臉部完整入鏡。'
                : r.light < 28
                  ? '光線偏暗，請增加正面柔光。'
                  : r.light > 244
                    ? '光線太亮，請避開強光。'
                    : Number.isFinite(r.light)
                      ? '入鏡與亮度合適，可以開始。'
                      : '入鏡正常，這部裝置未提供亮度。'
    } else if (step <= 7) {
      next.textContent = done ? '下一步' : '開始採樣 · ' + r.engine.calibration.duration / 1000 + ' 秒'
      next.disabled = !done && !ready()
      if (!ready() && !done) text = '請在鏡頭前保持臉部清晰，或略過此步。'
    } else if (step === 8) {
      next.disabled = false
      next.textContent = '確認模型對應'
      text =
        r.rig.count +
        ' 個表情已連動 · ' +
        Object.keys(r.bones).length +
        ' 個骨骼用途。' +
        (r.model.shapeCount - r.rig.count) +
        ' 個表情未自動連動。'
    } else {
      next.disabled = completed
      next.textContent = completed ? '已儲存' : '完成並儲存'
      text = completed
        ? '已存至「' + r.profile.label + '」。'
        : (Object.keys(r.engine.calibration.rest.neutral).length ? '已有中性基準。' : '未採集中性基準。') +
          '已自訂 ' +
          Object.keys(r.engine.calibration.rest.ranges).length +
          ' 個方向。'
    }
    if ($('stepState').textContent !== text) $('stepState').textContent = text
  }
  function go(i) {
    cancelAnimationFrame(frame)
    const c = r.engine.calibration
    c.cancel()
    c.step = step = i
    done = completed = false
    message = ''
    const n = String(i + 1).padStart(2, '0')
    $('stepNumber').textContent = 'STEP ' + n + ' / 10'
    $('wizardTrack').innerHTML = steps
      .map((_, j) => '<i class="' + (j < i ? 'done' : j === i ? 'active' : '') + '"></i>')
      .join('')
    $('stepTitle').textContent = steps[i][0]
    $('stepHelp').textContent = steps[i][1]
    $('calProgress').hidden = true
    back.disabled = i === 0
    skip.disabled = !(i > 0 && i < 8)
    skip.textContent = '略過此步'
    prompt()
  }
  function collect() {
    const c = r.engine.calibration
    if (!saved) {
      saved = c.rest
      c.rest = structuredClone(c.rest)
    }
    c.startStep(step, performance.now())
    next.disabled = back.disabled = true
    next.textContent = '採樣中…'
    skip.textContent = '取消採樣'
    $('calProgress').hidden = false
    function tick(t) {
      if (!c.active) return
      const elapsed = c.elapsed(t)
      $('calProgress').value = limit(elapsed / c.duration)
      $('stepState').textContent = '已取得 ' + c.count + ' 張有效影格'
      if (elapsed >= c.duration && (c.count >= 6 || elapsed >= Math.max(6000, c.duration * 1.75))) {
        const result = c.finish()
        $('calProgress').hidden = true
        done = !!result.count
        message = result.message
        back.disabled = false
        skip.textContent = done ? '重新採樣' : '略過此步'
        if (done) r.engine.processor.reset()
        prompt()
      } else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  next.onclick = () => {
    if (step === 0 && !r.tracking) return r.startFace()
    if (step === 9) {
      try {
        r.profile.rest = r.engine.calibration.rest
        name()
        saved = null
        completed = true
        prompt()
      } catch (e) {
        toast(e.message)
      }
    } else if (step === 0 || step === 8 || done) go(step + 1)
    else collect()
  }
  skip.onclick = () => go(done || r.engine.calibration.active ? step : step + 1)
  back.onclick = () => go(Math.max(0, step - 1))
  function quit() {
    cancelAnimationFrame(frame)
    if (!r.engine) return
    const c = r.engine.calibration
    if (saved) c.rest = saved
    saved = null
    c.cancel()
  }
  $('resetWizard').onclick = () => {
    quit()
    saved = r.profile.rest
    r.engine.calibration.rest = emptyPose()
    r.engine.processor.reset()
    go(0)
  }
  return {
    mount() {
      quit()
      settings()
      go(0)
    },
    prompt,
    quit,
    get editing() {
      return !!saved
    },
    stopped() {
      if (!$('calProgress').hidden) go(step)
      else prompt()
    },
  }
}

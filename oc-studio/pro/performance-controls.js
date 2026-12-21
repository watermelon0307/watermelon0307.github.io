import { $, range, toast, esc, icon, download, dialog } from '../common.js'
import { directions, vowels, zero } from './types.ts'
import { LipSyncEngine, parseCues, mouthValues } from './lip-sync.ts'
import { limits } from './profiles.ts'
import { motionTools } from './motion-tools.js'

export function createPerformanceControls(r) {
  const lips = new LipSyncEngine($('voiceAudio'))
  let vowel,
    weight = 1,
    previewed,
    values = {},
    lastAudio = false,
    motionUpdate
  const quick = new Map()
  function changes() {
    const out = Object.fromEntries(quick.entries())
    if (previewed != null) out[previewed] = weight
    return out
  }
  function voice(t) {
    if (vowel) return mouthValues({ [vowel]: 1 })
    return lips.sample(t)
  }
  function update() {
    $('testShape').setAttribute('aria-pressed', String(previewed != null))
    $('testShape').textContent = previewed == null ? '套用表情' : '取消表情'
    for (const b of $('vowelKeys').children) b.setAttribute('aria-pressed', String(vowel === b.dataset.key))
    for (const b of $('quickShapes').querySelectorAll('button[data-index]'))
      b.setAttribute('aria-pressed', String(quick.has(+b.dataset.index)))
    r.preview()
  }
  function press(h, on) {
    if (on) quick.set(h.index, h.weight)
    else quick.delete(h.index)
    update()
  }
  function keys() {
    $('quickShapes').replaceChildren()
    for (const item of r.profile.hotkeys) {
      if (!r.model.shapes[item.index] || r.model.shapes[item.index].available === false) continue
      const row = document.createElement('div')
      row.className = 'formLine'
      const name = r.model.shapes[item.index].name
      row.innerHTML =
        '<button class="wide shortcut" data-index="' +
        item.index +
        '"><kbd>' +
        item.key +
        '</kbd><span>' +
        esc(name) +
        '</span><small>' +
        Math.round(item.weight * 100) +
        '%</small></button><button class="icon" title="解除綁定" aria-label="解除熱鍵 ' +
        item.key +
        '">' +
        icon('x') +
        '</button>'
      const b = row.firstElementChild
      b.setAttribute('aria-pressed', String(quick.has(item.index)))
      if (item.hold) {
        b.onpointerdown = (e) => {
          b.setPointerCapture(e.pointerId)
          press(item, true)
        }
        b.onlostpointercapture = () => press(item, false)
        b.onkeydown = (e) => {
          if ([' ', 'Enter'].includes(e.key)) press(item, true)
        }
        b.onkeyup = b.onblur = () => press(item, false)
      } else b.onclick = () => press(item, !quick.has(item.index))
      row.lastElementChild.onclick = () => {
        quick.delete(item.index)
        r.profile.hotkeys = r.profile.hotkeys.filter((h) => h !== item)
        r.save()
        keys()
        update()
      }
      $('quickShapes').append(row)
    }
  }
  function keydown(e) {
    if (
      !r.enabled ||
      !r.model ||
      dialog.open ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.matches?.('input,select,textarea,[contenteditable]')
    )
      return
    const action = r.profile.hotkeys.find((h) => h.key === e.key)
    if (!action) return
    e.stopImmediatePropagation()
    e.preventDefault()
    if (e.repeat) return
    press(action, action.hold || !quick.has(action.index))
  }
  document.addEventListener('keydown', keydown, true)
  document.addEventListener(
    'keyup',
    (e) => {
      if (!r.enabled || !r.model) return
      const action = r.profile.hotkeys.find((h) => h.key === e.key && h.hold)
      if (action) press(action, false)
    },
    true,
  )
  window.addEventListener('blur', () => {
    if (r.enabled && r.model) for (const h of r.profile.hotkeys) if (h.hold) press(h, false)
  })
  function controls(id, entries) {
    const root = $(id)
    root.replaceChildren()
    for (const [key, label, ok = true] of entries) {
      const initial = Math.round(r.profile.settings[key] * 100)
      range(root, 'opt-' + key, label, 0, limits[key] * 100, initial, '%', (n) => {
        r.profile.settings[key] = n / 100
        r.save()
        r.preview()
      })
      const input = $('opt-' + key)
      input.disabled = !ok
      if (!ok) input.closest('label').title = '模型沒有對應骨骼或表情'
    }
  }
  function movement() {
    $('gestureHint').textContent = r.arms?.arms
      ? '開始追蹤前可加入四秒的循環動作。播放時可同時面捕。'
      : '需要相連的上臂、前臂與手腕。'
    const map = r.bones
    const info = r.model.physics
    const has = (k) => map[k] != null
    const links = r.rig.links
    controls('movementRanges', [
      ['translate', '頭部相對位移', has('head')],
      ['neck', '頸部分擔角度', has('neck') && has('head')],
      ['gaze', '視線幅度', has('leftEye') || has('rightEye') || links.some((k) => /look/i.test(k))],
      ['jaw', '下顎骨骼幅度', has('jaw')],
      ['breath', '待機呼吸', has('chest')],
      ['shoulders', '肩膀連動', has('leftShoulder') || has('rightShoulder')],
    ])
    const available = !!(info.springs + info.secondary)
    $('secondaryPhysics').disabled = !available
    $('secondaryPhysics').checked = r.profile.settings.springs && available
    $('physicsInfo').textContent = info.springs
      ? '模型內建 ' + info.springs + ' 個 Spring Bone 關節。'
      : info.secondary
        ? '已識別 ' + info.secondary + ' 個可模擬的飾品或衣髮關節。'
        : '沒有偵測到可用的飾品或彈簧骨骼。'
    $('springRange').hidden = !info.secondary
    controls('springRange', [['inertia', '衣髮慣性', r.profile.settings.springs]])
    controls('mixerRanges', [
      ['smileEyes', '笑眼連動', links.some((k) => /blink|eyeSquint/i.test(k))],
      ['lidFollow', '眼皮跟隨', links.some((k) => /blink/i.test(k))],
    ])
  }
  $('secondaryPhysics').onchange = (e) => {
    r.profile.settings.springs = e.target.checked
    r.save()
    movement()
  }
  $('triggerShape').onchange = () => {
    previewed = null
    update()
  }
  $('testShape').onclick = () => {
    previewed = previewed == null ? +$('triggerShape').value : null
    update()
  }
  $('releaseShapes').onclick = () => {
    vowel = previewed = null
    quick.clear()
    update()
  }
  for (let n = 1; n <= 10; n++) $('hotkey').append(new Option(n % 10, n % 10))
  $('addHotkey').onclick = () => {
    const index = +$('triggerShape').value,
      key = $('hotkey').value
    r.profile.hotkeys = r.profile.hotkeys.filter((h) => h.key !== key && h.index !== index)
    r.profile.hotkeys.push({ key, index, weight, hold: $('holdType').value === 'hold' })
    quick.clear()
    previewed = null
    r.save()
    keys()
    update()
  }
  range($('exprAmount'), 'exprLevel', '表情強度', 0, 100, 100, '%', (n) => {
    weight = n / 100
    update()
  })
  for (const [i, k] of vowels.entries()) {
    const btn = document.createElement('button')
    btn.dataset.key = k
    btn.textContent = 'AIUEO'[i]
    btn.setAttribute('aria-pressed', 'false')
    btn.onclick = () => {
      vowel = vowel === k ? null : k
      update()
    }
    $('vowelKeys').append(btn)
  }
  $('voicePriority').onchange = (e) => {
    r.profile.settings.priority = e.target.value
    r.save()
    update()
  }
  $('pickVoice').onclick = () => $('voiceFile').click()
  $('pickCues').onclick = () => $('cueFile').click()
  let fileName = ''
  function clearAudio() {
    lips.release()
    fileName = ''
    $('pickCues').disabled = true
    $('voiceName').textContent = '可載入 AI 或一般語音檔。沒有對齊時間軸時，以音量和頻帶估計口型。'
    $('voiceTimeline').hidden = true
    $('voicePlay').textContent = '播放語音'
  }
  $('voiceFile').onchange = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 120 * 1024 ** 2) return toast('請使用 120 MB 以內的本機音訊')
    lips.load(file)
    fileName = file.name
    $('voiceName').textContent = '載入中 · ' + file.name
  }
  const audio = lips.audio
  audio.onloadedmetadata = () => {
    $('voiceName').textContent = '頻帶估算 · ' + fileName
    $('voiceTimeline').hidden = $('pickCues').disabled = false
    $('voiceTime').max = audio.duration
    $('voiceTime').value = 0
    $('voicePlay').textContent = '播放語音'
  }
  audio.onerror = () => {
    if (fileName) {
      clearAudio()
      toast('無法解碼語音，請使用 WAV 或 MP3 檔')
    }
  }
  $('voiceTime').oninput = (e) => {
    audio.currentTime = +e.target.value
  }
  $('voicePlay').onclick = async () => {
    if (lips.active) lips.pause()
    else
      try {
        vowel = null
        await lips.play()
      } catch (e) {
        toast(e.message)
      }
    update()
  }
  audio.onplay = () => {
    $('voicePlay').textContent = '暫停語音'
  }
  audio.onpause = audio.onended = () => {
    $('voicePlay').textContent = '播放語音'
  }
  audio.ontimeupdate = () => {
    const el = $('voiceTime')
    el.value = audio.currentTime
    el.style.setProperty('--pct', (100 * audio.currentTime) / (audio.duration || 1) + '%')
  }
  $('voiceClear').onclick = () => {
    clearAudio()
    update()
  }
  $('cueFile').onchange = async (e) => {
    const f = e.target.files[0],
      src = audio.src
    e.target.value = ''
    if (!f) return
    if (f.size > 4000000) return toast('時間軸過大')
    try {
      const data = parseCues(await f.text())
      if (src !== audio.src) return
      lips.cues = data
      $('voiceName').textContent = data.length + ' 個對齊口型 · ' + fileName
    } catch {
      toast('時間軸格式不正確，請檢查秒數和母音。')
    }
  }
  function resetDemo() {
    values = {}
    for (const input of $('simulation').querySelectorAll('input')) {
      input.value = input.min < 0 ? 0 : input.id.startsWith('sim-eyeBlink') ? 100 : 0
      input.dispatchEvent(new Event('input'))
    }
  }
  function simulate(on) {
    r.simulating = on
    $('simulation').hidden = $('resetSimulation').hidden = !on
    $('simulate').setAttribute('aria-pressed', String(on))
    $('simulate').textContent = on ? '結束手動預覽' : '啟用手動預覽'
    r.preview()
  }
  $('simulate').onclick = () => simulate(!r.simulating)
  $('resetSimulation').onclick = resetDemo
  for (const [key, title, max] of [
    ['headYaw', '左右轉頭', 60],
    ['headPitch', '抬頭 / 低頭', 36],
    ['headRoll', '頭部傾斜', 45],
    ['headX', '左右位移', 12],
    ['headY', '上下位移', 10],
    ['headZ', '前後位移', 18],
    ['eyeBlinkLeft', '左眼開合'],
    ['eyeBlinkRight', '右眼開合'],
    ['gazeX', '水平視線', 100],
    ['gazeY', '垂直視線', 100],
    ['browOuterUpLeft', '左眉高度'],
    ['browOuterUpRight', '右眉高度'],
    ['jawOpen', '下顎開合'],
    ['mouthSmileLeft', '左嘴角'],
    ['mouthSmileRight', '右嘴角'],
    ['mouthPucker', '嘟嘴'],
    ['cheekPuff', '鼓腮'],
  ]) {
    const blink = key.startsWith('eyeBlink'),
      head = key.startsWith('head')
    range(
      $('simulation'),
      'sim-' + key,
      title,
      max ? -max : 0,
      max || 100,
      blink ? 100 : 0,
      head ? (max > 20 ? '°' : ' cm') : '%',
      (v) => {
        if (key.startsWith('gaze')) {
          for (const side of directions) {
            const [a, b] = key === 'gazeY' ? ['Up', 'Down'] : side === 'Left' ? ['Out', 'In'] : ['In', 'Out']
            values['eyeLook' + a + side] = Math.max(0, v / 100)
            values['eyeLook' + b + side] = Math.max(0, -v / 100)
          }
        } else values[key] = head ? v : (blink ? 100 - v : v) / 100
        if (r.simulating) r.preview()
      },
    )
  }
  function mount() {
    movement()
    const m = r.model
    $('voicePriority').value = r.profile.settings.priority
    $('triggerShape').replaceChildren(
      ...m.shapes.flatMap((s, i) => (s.available === false ? [] : [new Option(s.name, i)])),
    )
    for (const id of ['testShape', 'addHotkey', 'triggerShape', 'hotkey', 'holdType', 'exprLevel'])
      $(id).disabled = !m.shapeCount
    lipsReady()
    keys()
    motionUpdate = motionTools(
      $('proMotionFiles'),
      m,
      'pro',
      clips,
      () => r.enabled && !r.tracking && r.model === m,
    )
    clips()
  }
  function clips() {
    motionUpdate?.()
    const m = r.model
    $('labClip').replaceChildren(
      new Option('靜止', -1),
      ...m.animations.map((clip, i) => new Option(clip.name || '片段 ' + (i + 1), i)),
    )
    $('labClip').value = m.selectedClip()
    $('labPlay').textContent = m.playing() ? '暫停' : '播放'
    $('labPlay').disabled = $('labClip').disabled = $('labStop').disabled = !m.animations.length
    $('takeNote').textContent =
      (m.animations.length ? '' : '這個模型還沒有動作片段。') +
      (m.kind === 'VRM'
        ? 'VRM 動捕會隨本機版本儲存，原始 VRM 不包含新增片段。'
        : '使用編輯版 GLB 可帶走錄下的動作。')
  }
  $('insertGesture').onclick = () => {
    if (r.tracking || !r.model || !r.arms?.arms) return
    try {
      const index = r.model.addGesture(r.arms, $('armPose').value)
      if (index < 0) throw Error('沒有可使用的手臂骨骼')
      r.model.animate(index, true)
      clips()
      toast('已加入動作。儲存新版本即可保留片段。')
    } catch (e) {
      toast(e.message)
    }
  }
  function lipsReady() {
    const ok =
      r.bones.jaw != null ||
      r.rig.links.some(
        (k) =>
          vowels.includes(k) ||
          ['jawOpen', 'mouthPucker', 'mouthFunnel', 'mouthStretchLeft', 'mouthStretchRight'].includes(k),
      )
    for (const button of $('vowelKeys').children) button.disabled = !ok
    for (const id of ['pickVoice', 'voicePriority']) $(id).disabled = !ok
    $('noLips').hidden = ok
    controls('lipRange', [['voice', '語音嘴型幅度', ok]])
    if (!ok) {
      vowel = null
      clearAudio()
    }
  }
  $('labPlay').onclick = () => {
    const m = r.model
    if (m.selectedClip() === -1) {
      m.animate(0, true)
      $('labClip').value = '0'
    } else m.play(!m.playing())
    $('labPlay').textContent = m.playing() ? '暫停' : '播放'
    motionUpdate?.()
  }
  $('labClip').onchange = (e) => {
    r.model.animate(+e.target.value, +e.target.value >= 0)
    motionUpdate?.()
    $('labPlay').textContent = r.model.playing() ? '暫停' : '播放'
  }
  $('labStop').onclick = () => {
    $('labClip').value = '-1'
    $('labClip').onchange({ target: $('labClip') })
  }
  function tick(time) {
    if (lips.active || lastAudio) r.preview(time)
    lastAudio = lips.active
  }
  function close() {
    motionUpdate = undefined
    $('proMotionFiles').replaceChildren()
    vowel = previewed = null
    quick.clear()
    lastAudio = r.simulating = false
    values = {}
    resetDemo()
    clearAudio()
    $('simulation').hidden = $('resetSimulation').hidden = true
    $('simulate').setAttribute('aria-pressed', 'false')
    $('simulate').textContent = '啟用手動預覽'
    $('testShape').setAttribute('aria-pressed', 'false')
    $('testShape').textContent = '套用表情'
    for (const b of $('vowelKeys').children) b.setAttribute('aria-pressed', 'false')
  }
  return {
    mount,
    movement() {
      movement()
      lipsReady()
    },
    tick,
    voice,
    changes,
    close,
    simulate,
    pause: () => lips.pause(),
    get values() {
      return values
    },
    get performing() {
      return !!(vowel || previewed != null || quick.size || lips.active)
    },
  }
}

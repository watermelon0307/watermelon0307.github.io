// Mutable demo state is owned by a single practice session. This module has
// no storage or transport. Events returned to the guide carry lesson IDs only.
export function createSandbox({ t, button, icon, esc, primary, dialog, close, redraw, notify, mark, finish }) {
  const data = {
    name: 'Haru',
    avatar: 0,
    bio: t('nameHint'),
    voice: 'guideVoice',
    persona: t('kind'),
    draft: t('sample'),
    memory: t('saved'),
    remember: true,
    important: false,
    selected: '',
    branch: false,
    starred: false,
    alt: false,
    place: 'AETHERLAND',
    balance: 0,
  }
  const field = (key, value) =>
    `<label>${t(key)}<input id="${key}" maxlength="60" value="${esc(value)}" required></label>`
  const area = (key, value) =>
    `<label>${t(key)}<textarea id="${key}" rows="3" maxlength="240" required>${esc(value)}</textarea></label>`
  const choice = (key, opts) =>
    `<div class="choices">${opts.map((opt) => button(key + ':' + opt, t(opt), '', `aria-pressed="${data[key] === opt}"`)).join('')}</div>`
  const toggle = (key, label) =>
    button(
      'flag:' + key,
      `<span>${t(label)}</span><i></i>`,
      'toggle',
      `role="switch" aria-checked="${data[key]}"`,
    )
  const option = (key, label, glyph) => button(key, icon(glyph, 19) + t(label), 'option')
  const avatar = () =>
    `<div class="roleAvatar" data-face="${data.avatar}">${data.avatar === 0 ? esc(data.name[0] || 'H') : icon(data.avatar === 1 ? 'memory' : 'quick', 38)}</div>`
  const preview = () => '<img class="preview" src="onboarding/world.webp" alt="">'
  function role(step) {
    const fields = [
      '',
      '',
      `<div class="avatars" role="group" aria-label="${t('avatar')}">${['role', 'memory', 'quick'].map((glyph, i) => button('face:' + i, icon(glyph), '', `aria-label="${t('avatar')} ${i + 1}" aria-pressed="${data.avatar === i}"`)).join('')}</div>` +
        field('name', data.name) +
        field('bio', data.bio),
      area('persona', data.persona),
      `<strong>${t('script')} · ${t('free')}</strong>${choice('voice', ['guideVoice', 'deepVoice'])}${button('play', icon('on') + t('play'), 'secondary')}`,
      `<h2>${esc(data.name)}</h2><p>${esc(data.bio)}</p><p>${esc(data.persona)}</p><small>${t('script')} · ${t(data.voice)} · ${t('free')}</small>`,
    ]
    return (
      avatar() +
      `<div data-target="role.form" class="glass form">${fields[step]}${primary('submit', step === 5 ? 'savedRole' : 'next')}</div>`
    )
  }
  function thread() {
    if (data.cleared) return '<p>' + t('deleted') + '</p>' + button('restartChat', t('tryAgain'), 'secondary')
    return `<div class="thread">${data.branch ? '<small>' + t('branch') + '</small>' : ''}
    <button class="bubble mine" type="button" data-do="message" aria-haspopup="dialog">${data.starred ? icon('memory', 18) : ''}${esc(data.draft)}</button>
    ${data.photo ? preview() : ''}
    <div class="response" aria-live="polite"><b>H</b><div class="bubble">${t(data.alt ? 'otherReply' : 'reply')}</div></div>
    <div class="thread-note"><small>${t('hold')}</small>${button('instant', t('instant'), 'quiet accent', 'hidden')}</div>
    <div class="band">${option('play', 'play', 'on')}${option('message', 'messageMenu', 'settings')}</div></div>`
  }
  function memory() {
    return `<div class="glass form"><h2>${t('memory')}</h2>
    <input type="search" id="filter" aria-label="${t('memory.search')}" placeholder="${t('memory.search')}">
    <div class="rows">${toggle('remember', 'memory.switch')}</div>
    <div id="match" class="fields">${area('memory', data.memory)}
    <div class="rows">${toggle('important', 'memory.star')}</div>
    <div class="band">${option('export', 'memory.export', 'backup')}${option('delete', 'delete', 'close')}</div>
    ${primary('saveMemory', 'save', false)}</div>
    <p hidden id="noMatch">${t('noMatch')}</p></div>`
  }
  function automation() {
    const list = ['trigger', 'action', 'output']
    return `<div class="glass form"><h2>${t('autoFlow')}</h2>
      ${list.map((name, i) => `<label><small>${t('autoFlow.' + name)}</small><strong>${['21:00', t('today'), t('notifications')][i]}</strong></label>`).join('')}
      <p>${t('autoFlow.scope.info')} ${t('autoFlow.expiry.info')} ${t('autoFlow.revoke.info')}</p>
      ${data.access ? button('revoke', t('autoFlow.revoke'), 'secondary') : button('allow', t('allow'), 'secondary')}
      <p>${t('autoFlow.confirm.info')}</p>
      ${button('simulate', t('simulate'), 'primary', data.access ? '' : 'disabled')}</div>`
  }
  function world() {
    if (!data.entered)
      return `<div class="glass form"><h2>${t('world.identity')}</h2>
      <label>${t('world.lobby')}<select id="place"><option>AETHERLAND</option><option>新霓市</option><option>白瀨町</option><option>九霄境</option></select></label>
      ${field('name', data.name)}${primary('explore', 'explore')}</div>`
    return `<div class="glass form"><h2>${esc(data.place)}</h2>
      <small>${esc(data.name)} · ${data.walked ? '09:30' : '09:00'}</small>
      ${preview()}<p>${data.walked ? t('sampleEvent') : t('world.action.info')}</p>
      ${data.walked ? primary('saveWorld', 'save') : primary('walk', 'schedule')}</div>`
  }
  function budget() {
    return `<div class="glass form"><h2>${t('life.budget')}</h2>
      ${choice('kind', ['income', 'expense'])}
      <label>${t('amount')}<input id="amount" type="number" required min="1" max="100000" value="${data.amount || 50}"></label>
      ${primary('budget', 'save')}</div>`
  }
  data.kind = 'expense'
  function handle(key, value) {
    switch (key) {
      case 'face':
        data.avatar = +value
        redraw()
        break
      case 'voice':
      case 'kind':
        data[key] = value
        redraw()
        break
      case 'message':
        mark('chat.hold')
        dialog(
          t('messageMenu'),
          [
            ['editMessage', 'chat.edit', 'settings'],
            ['favorite', 'chat.star', 'memory'],
            ['retry', 'chat.retry', 'replay'],
            ['branch', 'chat.branch', 'plus'],
            ['remove', 'chat.clear', 'close'],
          ]
            .map((args) => option(...args))
            .join(''),
        )
        break
      case 'editMessage':
        dialog(t('chat.edit'), area('message', data.draft) + primary('saveEdit', 'save'))
        break
      case 'saveEdit': {
        const box = document.getElementById('message')
        if (!box.value.trim()) {
          box.value = ''
          box.reportValidity()
          break
        }
        data.draft = box.value.trim()
        mark('chat.edit')
        redraw()
        break
      }
      case 'favorite':
        data.starred = true
        mark('chat.star')
        redraw()
        notify(t('bookmarked'))
        break
      case 'retry':
        data.alt = !data.alt
        mark('chat.retry')
        redraw()
        break
      case 'branch':
        data.branch = true
        mark('chat.branch')
        redraw()
        break
      case 'remove':
        dialog(
          t('clearConfirm'),
          button('clearChat', t('delete'), 'danger') + button('close', t('cancel'), 'secondary'),
        )
        break
      case 'clearChat':
        data.cleared = true
        data.draft = ''
        mark('chat.clear')
        redraw()
        break
      case 'image':
        dialog(t('chat.image'), preview() + '<p>' + t('demo') + '</p>' + primary('attach', 'chat.image'))
        break
      case 'attach':
        data.photo = true
        mark('chat.image')
        close()
        notify(t('stored'))
        break
      case 'flag':
        data[value] = !data[value]
        mark(value === 'important' ? 'memory.star' : 'memory.switch')
        redraw()
        break
      case 'delete':
        dialog(
          t('confirmDelete'),
          button('confirmDelete', t('delete'), 'danger') + button('close', t('cancel'), 'secondary'),
        )
        break
      case 'confirmDelete':
        data.memory = ''
        mark('memory.delete')
        finish()
        notify(t('deleted'))
        break
      case 'saveMemory':
        if (!data.memory.trim()) return notify(t('invalid'))
        mark('memory.edit')
        finish()
        break
      case 'export': {
        const link = document.createElement('a')
        link.download = 'warmth-demo.txt'
        const url = URL.createObjectURL(new Blob([data.memory], { type: 'text/plain;charset=utf-8' }))
        link.href = url
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        mark('memory.export')
        break
      }
      case 'allow':
        data.access = true
        mark('autoFlow.expiry')
        redraw()
        break
      case 'revoke':
        data.access = false
        mark('autoFlow.revoke')
        redraw()
        notify(t('revoked'))
        break
      case 'simulate':
        if (!data.access) return
        data.access = false
        mark('autoFlow.output')
        finish()
        notify(t('simulated'))
        break
      case 'bill':
        dialog(t('wallet.bill'), '<p>100 − 0 = 100</p><p>' + t('free') + '</p>' + primary('end', 'finish'))
        break
      case 'end':
        mark('wallet.bill')
        finish()
        break
      case 'budget': {
        const amount = document.getElementById('amount')
        if (!amount.reportValidity()) return
        data.balance = Number(amount.value) * (data.kind === 'income' ? 1 : -1)
        mark('life.budget')
        finish()
        notify(String(data.balance))
        break
      }
      case 'explore': {
        const name = document.getElementById('name')
        if (!name.value.trim()) {
          name.value = ''
          name.reportValidity()
          break
        }
        data.place = document.getElementById('place').value
        data.name = name.value
        data.entered = true
        mark('world.identity')
        redraw()
        break
      }
      case 'walk':
        data.walked = true
        mark('world.action')
        redraw()
        break
      case 'saveWorld':
        data.save = { name: data.name, place: data.place, walked: data.walked }
        mark('world.save')
        finish()
        break
    }
  }
  function bind(root) {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    root.addEventListener(
      'input',
      (e) => {
        const { id, value } = e.target
        if (['name', 'persona', 'draft', 'bio', 'memory', 'amount'].includes(id)) data[id] = value
        if (id === 'filter') {
          const match = data.memory.toLocaleLowerCase().includes(value.toLocaleLowerCase())
          document.getElementById('match').hidden = !match
          document.getElementById('noMatch').hidden = match
          if (value && match) mark('memory.search')
        }
      },
      options,
    )
    const msg = root.querySelector('button.bubble')
    let timer
    if (msg) {
      msg.addEventListener(
        'pointerdown',
        () => {
          timer = setTimeout(() => handle('message'), 460)
        },
        options,
      )
      msg.addEventListener('contextmenu', (e) => e.preventDefault(), options)
      for (const event of ['pointerup', 'pointercancel', 'pointerleave'])
        msg.addEventListener(event, () => clearTimeout(timer), options)
    }
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }
  return { data, role, thread, memory, automation, world, budget, handle, bind }
}

// A separate, device-scoped client. It never receives the gateway management key.
import { check, newId, safeData } from './graph.mjs'
import { esc, field, button as btn, $ } from './ui.mjs'
const hex = (buf) => Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('')
const encoder = new TextEncoder()
async function post(origin, path, payload, request) {
  const target = new URL(origin)
  check(target.origin === origin && target.protocol === 'https:', '請填入不含路徑的 HTTPS 主機來源')
  const res = await request(origin + '/link/' + path, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify(payload),
  })
  check(res.ok, '請確認裝置授權、網址、HTTPS 憑證與配對碼')
  return safeData(await res.json())
}
export async function enroll(origin, name, code, request = fetch) {
  check(/^[a-f0-9]{32}$/.test(code) && name.trim() && name.length <= 60, '請填寫裝置名稱和一次性配對碼')
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ])
  const bytes = await crypto.subtle.exportKey('raw', kp.publicKey)
  const fingerprint = hex(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 24)
  const response = await post(origin, 'pair', { code, name, publicKey: hex(bytes) }, request)
  check(response.fingerprint === fingerprint && /^d[0-9a-f]{32}$/.test(response.id), '配對指紋不符')
  return { name, origin, id: response.id, fingerprint, key: kp.privateKey, messages: [] }
}
export async function synchronize(device, message = '', request = fetch, platform = 'Browser') {
  const { origin, id, key } = device
  const { nonce } = await post(origin, 'challenge', { id }, request)
  check(/^[a-f0-9]{48}$/.test(nonce), '無效裝置挑戰')
  const data = JSON.stringify({
    origin,
    id,
    nonce,
    platform,
    ack: device.messages.slice(-16).map((m) => m.id),
    ...(message ? { message, event: newId('e') } : {}),
  })
  const signature = hex(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(data)),
  )
  const result = await post(origin, 'sync', { data, signature }, request)
  check(Array.isArray(result.messages) && result.messages.length <= 16, '無效裝置回應')
  const all = new Map(device.messages.map((m) => [m.id, m]))
  for (const m of result.messages) {
    check(
      /^m[0-9a-f]{32}$/.test(m.id) && typeof m.text === 'string' && m.text.length <= 2000,
      '裝置訊息格式無效',
    )
    all.set(m.id, m)
  }
  return { ...device, messages: [...all.values()].slice(-48), at: Date.now(), triggered: result.triggered }
}
export async function devices(action, id, { backend, db, local, show, insertNode, makeNode, close, time }) {
  const title = 'WARMTH Link · 裝置中心'
  if (backend !== local) {
    if (action === 'linkInvite') {
      const invite = await backend.invite()
      show(
        '新增裝置',
        '<p>在另一部裝置開啟 Flow Studio → 裝置中心，輸入以下資料。配對碼五分鐘內有效，請勿分享給他人。</p><pre>' +
          esc(invite.origin) +
          '</pre><pre>' +
          esc(invite.code) +
          '</pre>' +
          btn('linkPanel', '檢查待核准裝置', '', 'primary'),
      )
      return
    }
    if (action === 'linkRemove' && confirm('撤銷這部裝置並刪除主機上尚未送達的訊息？'))
      await backend.remove('devices', id)
    if (action === 'linkAllow') {
      const [device, fingerprint] = id.split(':')
      if (confirm('請確認另一部裝置顯示相同指紋 ' + fingerprint + '。核准後可同步指定訊息及觸發已綁定事件。'))
        await backend.approveDevice(device, fingerprint)
    }
    if (action === 'linkNode') {
      const n = makeNode('sendDevice', 0, { id, text: '{{trigger.message}}' })
      insertNode(n)
      close()
      return
    }
    const { enabled, items } = await backend.list('devices')
    show(
      title,
      (enabled
        ? btn('linkInvite', '新增配對', 'plus', 'primary') + btn('linkPanel', '重新整理')
        : '<p>主機未啟用 HTTPS 裝置通道。請在主機設定 deviceLink 後重啟。本機管理埠不對外開放。</p>') +
        items
          .map(
            (d) =>
              '<div class="card"><h3>' +
              esc(d.name) +
              '</h3><p>指紋 ' +
              esc(d.fingerprint) +
              '</p><small>' +
              (d.status === 'active'
                ? '已核准 · 待取 ' + d.pending + ' 則 · ' + (d.lastSeen ? time(d.lastSeen) : '尚未同步')
                : '等待核准') +
              '</small>' +
              (d.status === 'active'
                ? '<p>排程事件名稱</p><pre>' +
                  esc(d.event) +
                  '</pre>' +
                  btn('linkNode', '加入裝置訊息節點', 'plus', 'secondary', d.id)
                : btn('linkAllow', '核對指紋並核准', '', 'primary', d.id + ':' + d.fingerprint)) +
              btn('linkRemove', '撤銷裝置', '', 'danger', d.id) +
              '</div>',
          )
          .join(''),
    )
    return
  }
  const key = 'warmth-link'
  let device = await db.get('settings', key)
  if (action === 'linkForget' && confirm('清除此瀏覽器的裝置私鑰及已收訊息？請一併在主機撤銷授權。')) {
    await db.change('settings', key, () => undefined)
    device = null
  }
  if (action === 'linkEnroll' && !device) {
    const account = await enroll(
      $('#link-url').value.trim(),
      $('#link-name').value.trim(),
      $('#link-code').value.trim(),
    )
    device = await db.change('settings', key, (old) => old || account)
  }
  if (device && ['linkFetch', 'linkSend'].includes(action)) {
    const message = action === 'linkSend' ? $('#link-text').value.trim() : ''
    if (action === 'linkSend') {
      check(message, '請填寫事件內容')
      if (!confirm('將事件內容傳送至 ' + device.origin + '，並觸發主機上已綁定的工作流？')) return
    }
    const next = await synchronize(device, message, fetch, navigator.platform.slice(0, 80))
    device = await db.change('settings', key, (current) => {
      check(current?.id === device.id && current.at === device.at, '另一個頁面已修改此裝置，請重新整理')
      return next
    })
  }
  if (!device) {
    show(
      title,
      '<p>以這部裝置接收核准的工作流訊息。請先在背景主機產生一次性配對碼。配對私鑰只存在此瀏覽器。</p>' +
        field('link-url', '主機 HTTPS 來源', '', 'url', 'placeholder="https://host.example:8797"') +
        field('link-name', '裝置名稱', '', 'text', 'maxlength="60"') +
        field('link-code', '一次性配對碼', '', 'password', 'autocomplete="off"') +
        btn('linkEnroll', '送出配對請求', 'network', 'primary'),
    )
  } else {
    show(
      title,
      '<h3>' +
        esc(device.name) +
        '</h3><small>' +
        esc(device.origin) +
        '</small><pre>指紋 ' +
        esc(device.fingerprint) +
        '</pre>' +
        '<p>' +
        (device.at
          ? '上次同步 ' + time(device.at) + ' · 觸發 ' + device.triggered + ' 個工作流'
          : '請在主機核對相同指紋並核准，再同步訊息。') +
        '</p>' +
        btn('linkFetch', '同步收件匣', 'network', 'primary') +
        '<details><summary>傳送事件</summary>' +
        field('link-text', '事件內容', '', 'text', 'maxlength="2000"') +
        btn('linkSend', '傳送並同步') +
        '</details>' +
        device.messages
          .slice()
          .reverse()
          .map((m) => '<div class="card"><small>' + time(m.at) + '</small><p>' + esc(m.text) + '</p></div>')
          .join('') +
        btn('linkForget', '移除本機配對', '', 'danger'),
    )
  }
}

import { check } from './graph.mjs'
const resources = {
  models: 'models',
  devices: 'devices',
  flows: 'workflows',
  runs: 'runs',
  skills: 'skills',
  schedules: 'schedules',
  settings: 'settings',
  audit: 'audit',
  servers: 'servers',
  questions: 'questions',
}
export function remote(port, token) {
  const user = globalThis.WMCP?.owner()
  const identity = globalThis.YWIdn?.scope
  const bound = () =>
    (typeof document === 'undefined' || !!user) &&
    user === globalThis.WMCP?.owner() &&
    identity === globalThis.YWIdn?.scope &&
    globalThis.YWIdn?.isCurrent?.() !== false &&
    globalThis.WOS?.isCurrentProfile?.() !== false
  check(Number.isInteger(port) && port >= 1024 && port < 65536 && token.length >= 32, '請檢查主機埠號與密鑰')
  async function request(path, method = 'GET', data) {
    check(bound(), '帳號已切換，請重新連線')
    const result = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    })
    const value = await result.json()
    check(bound(), '帳號已切換，請重新連線')
    check(result.ok, value?.error || '無法連接背景主機')
    return value
  }
  // EventSource cannot set Authorization. Use an authenticated fetch stream
  // so that neither the URL nor a browser history entry carries the token.
  async function watch(id, signal, updated) {
    check(bound(), '帳號已切換')
    const response = await fetch(
      'http://127.0.0.1:' + port + '/api/runs/' + encodeURIComponent(id) + '/events',
      {
        headers: { Authorization: 'Bearer ' + token, Accept: 'text/event-stream' },
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        signal,
      },
    )
    check(
      response.ok && response.headers.get('content-type')?.startsWith('text/event-stream'),
      '無法訂閱執行進度',
    )
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        check(bound(), '帳號已切換')
        buffer += value
        check(buffer.length <= 524288, '事件過大')
        const lines = buffer.split('\n')
        buffer = lines.pop()
        for (const line of lines)
          if (line.startsWith('data:')) {
            const message = JSON.parse(line.slice(5))
            if (message.id === id) updated(message)
          }
      }
    } finally {
      await reader.cancel().catch(() => {})
    }
  }
  const send = (path, body) => request(path, 'POST', body)
  return {
    watch,
    active: () => request('active'),
    recent: () => request('recent'),
    list: (k) => request(resources[k]),
    get: (k, id) => request(resources[k] + '/' + encodeURIComponent(id)),
    tools: () => request('nodes/catalog').then((r) => r.tools),
    patch: (id, delta, revision) => request('workflows/' + id, 'PATCH', { delta, revision }),
    save: (id, graph, revision) =>
      revision ? request('workflows/' + id, 'PATCH', { graph, revision }) : send('workflows', { id, graph }),
    publish: (id, revision) => send('workflows/' + id + '/publish', { revision }),
    start: (id, version, message, key, options) =>
      send('workflows/' + id + '/run', { version, message, key, options }),
    review: (id, node) => send('runs/' + id + '/review', { node }),
    control: (id, action, node, ticket) => send('runs/' + id + '/' + action, { node, ticket }),
    schedule: (id, version, config) => send('schedules', { id, version, config }),
    emit: (event, message, unique) => send('events/' + encodeURIComponent(event), { message, unique }),
    toggle: (id) => send('schedules/' + id + '/toggle'),
    remove: (k, id) => request(resources[k] + '/' + id, 'DELETE'),
    skill: (id, pack, base) => send('skills', { id, pack, base }),
    budget: (limit) => send('settings/budget', { limit }),
    stop: (on) => send('settings/stop', { on }),
    sync: (id) => send('servers/' + id + '/sync'),
    enable: (id, on) => send('servers/' + id + '/enable', { on }),
    authorize: (id) => send('servers/' + id + '/authorize'),
    revoke: (id) => send('servers/' + id + '/revoke'),
    invite: () => send('devices/pair', {}),
    approveDevice: (id, fingerprint) => send('devices/' + id + '/approve', { fingerprint }),
    answer: (id, answer) => send('questions/' + id, { answer }),
  }
}

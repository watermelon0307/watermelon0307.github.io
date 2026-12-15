import { compile, external, check } from './graph.mjs'
import { Runtime } from './runtime.mjs'
self.onmessage = async ({ data }) => {
  try {
    compile(data.graph)
    if (!data.test) {
      self.postMessage({ id: data.id, ok: true })
      return
    }
    const rows = new Map()
    const store = {
      get: (t, k) => structuredClone(rows.get(t + '/' + k)),
      list: (t) =>
        [...rows.entries()].filter(([k]) => k.startsWith(t + '/')).map(([, v]) => structuredClone(v)),
      change(t, k, fn) {
        const v = fn(this.get(t, k))
        rows.set(t + '/' + k, structuredClone(v))
        return v
      },
    }
    const runtime = new Runtime(store, {
      policy: (n) =>
        check(
          !external.has(n.type) && !['approval', 'delay'].includes(n.type) && !n.breakpoint,
          '試跑不允許此節點 · ' + n.label,
        ),
    })
    await runtime.save('test', data.graph)
    await runtime.publish('test', 1)
    await runtime.start('test', 1, data.message, 'result')
    for (let i = 0; i <= data.graph.nodes.length; i++) {
      await runtime.tick()
      const result = store.get('runs', 'result')
      if (['Completed', 'Failed'].includes(result.status)) {
        self.postMessage({ result })
        return
      }
    }
    throw Error('超過試跑上限')
  } catch (e) {
    self.postMessage({ id: data.id, error: e.message })
  }
}

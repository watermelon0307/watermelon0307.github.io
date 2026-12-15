import { applyChanges } from './changes.mjs'
import { expandResource } from './resources.mjs'
import { nextTime, validateSchedule, muted } from './schedule.mjs'
export { nextTime } from './schedule.mjs'
import {
  check,
  copy,
  compile,
  validateDraft,
  newId,
  safeData,
  size,
  resolve,
  executeLocal,
  external,
  irreversible,
  validId,
} from './graph.mjs'

const terminal = ['Cancelled', 'Completed', 'Failed', 'Expired']
const now = () => Date.now()
const day = () => new Date().toISOString().slice(0, 10)
const done = (s) => ['Completed', 'Skipped', 'Handled'].includes(s?.status)
const limited = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max
const delay = (ms, signal) =>
  new Promise((ok, no) => {
    const t = setTimeout(ok, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(t)
        no(Error('已取消'))
      },
      { once: true },
    )
  })
function active(e, state) {
  if (state.status === 'Skipped') return false
  if (state.status === 'Handled') return e.when === 'error'
  return (
    !e.when ||
    (e.when !== 'error' &&
      e.when === (typeof state.output === 'boolean' ? String(state.output) : state.output?.branch))
  )
}
// store.change is one atomic read/modify/write. Long I/O never holds the transaction open.
export class Runtime {
  constructor(store, host) {
    this.db = store
    this.host = host
    this.controllers = new Map()
    this.busy = false
    this.work = new Map()
    this.events = Promise.resolve()
  }
  async save(id, graph, revision = 0) {
    check(validId(id), '無效工作流 ID')
    validateDraft(graph)
    return this.db.change('flows', id, (f) => {
      check((f?.revision || 0) === revision, '另一個視窗已更新，請重新載入或另存副本')
      return { ...f, id, revision: revision + 1, updated: now(), graph, versions: f?.versions || [] }
    })
  }
  async patch(id, delta, revision) {
    check(validId(id), '無效工作流 ID')
    const next = await this.db.change('flows', id, (f) => {
      check(f && f.revision === revision, '另一個視窗已更新，請重新載入或另存副本')
      return { ...f, graph: applyChanges(f.graph, delta), revision: revision + 1, updated: now() }
    })
    return { id, revision: next.revision, updated: next.updated }
  }
  async publish(id, revision) {
    return this.db.change('flows', id, (f) => {
      check(f && revision === f.revision, '草稿已變更')
      compile(f.graph, this.host.policy)
      check(f.versions.length < 100, '已達 100 個版本，請另存副本')
      f.versions.push({ version: f.versions.length + 1, at: now(), graph: copy(f.graph) })
      f.revision++
      return f
    })
  }
  async schedule(id, version, config) {
    const f = await this.db.get('flows', id)
    check(f?.versions[version - 1], '請先發布')
    const next = validateSchedule(config)
    if (config.after) {
      const prerequisite = await this.db.get('runs', config.after)
      check(
        prerequisite &&
          !prerequisite.erased &&
          (!terminal.includes(prerequisite.status) || prerequisite.status === 'Completed'),
        '前置任務不存在或未成功',
      )
      config = { ...config, maxRuns: 1 }
    }
    check((await this.db.list('schedules')).length < 256, '已達 256 個排程上限')
    const key = newId('s')
    return this.db.change('schedules', key, () => ({
      id: key,
      flow: id,
      name: f.versions[version - 1].graph.name,
      version,
      config,
      next,
      on: true,
      count: 0,
    }))
  }
  async toggle(id) {
    return this.db.change('schedules', id, (s) => {
      check(
        s &&
          (s.next || s.config.event || s.config.after) &&
          (!s.config.maxRuns || s.count < s.config.maxRuns),
        '排程不存在或已結束',
      )
      if (!s.on) delete s.error
      s.on = !s.on
      return s
    })
  }
  /** @template T
   * @param {()=>Promise<T>} fn
   * @returns {Promise<T>}
   */
  serial(fn) {
    const next = Promise.resolve(this.events).then(
      () => fn(),
      () => fn(),
    )
    this.events = next.catch(() => {})
    return next
  }
  async scheduled(id, key, message) {
    let s = await this.db.get('schedules', id)
    if (!s?.on) return
    if (s.pending) {
      // Recover between saving the reservation and completing the run insert.
      if (s.pending.key !== key) {
        await this.scheduled(id, s.pending.key, s.pending.message)
        s = await this.db.get('schedules', id)
        if (!s?.on) return
      } else message = s.pending.message
    }
    const existing = await this.db.get('runs', key)
    if (existing && !s.pending) {
      if (existing.erased) return
      check(
        existing.flow === s.flow && JSON.stringify(existing.trigger.message) === JSON.stringify(message),
        '事件識別碼衝突',
      )
      return key
    }
    if (!s.pending) {
      const prev = s.last && (await this.db.get('runs', s.last))
      const skip =
        !s.config.after &&
        !s.config.event &&
        ((s.config.skipMissed && now() - s.next >= 60000) ||
          (prev && !prev.erased && !terminal.includes(prev.status)))
      if (skip) {
        await this.db.change('schedules', id, (cur) => {
          if (!cur || cur.next !== s.next) return cur
          cur.skipped = (cur.skipped || 0) + 1
          cur.next = nextTime(cur.config, now())
          cur.on = cur.on && !!cur.next
          return cur
        })
        return
      }
      s = await this.db.change('schedules', id, (cur) => {
        if (cur?.on) cur.pending = { key, message }
        return cur
      })
      if (!s?.on) return
    }
    try {
      if (!existing)
        await this.start(s.flow, s.version, message, key, {
          priority: s.config.priority,
          schedule: id,
          quiet: s.config.quiet,
        })
      await this.db.change('schedules', id, (cur) => {
        if (cur?.pending?.key !== key) return cur
        cur.last = key
        delete cur.pending
        cur.count = (cur.count || 0) + 1
        cur.next = nextTime(cur.config, now())
        cur.on =
          cur.on &&
          !!(cur.next || cur.config.event) &&
          (!cur.config.maxRuns || cur.count < cur.config.maxRuns)
        if (!cur.on && !cur.config.event) cur.next = null
        return cur
      })
      return key
    } catch (e) {
      await this.db.change('schedules', id, (cur) => {
        if (cur?.pending?.key === key) {
          delete cur.pending
          cur.error = String(e.message).slice(0, 200)
          cur.on = false
        }
        return cur
      })
      throw e
    }
  }
  async emit(event, message = '', unique = newId('e')) {
    check(validId(event) && validId(unique), '事件 ID 錯誤')
    check(size(safeData(message)) <= 32768, '觸發訊息過長')
    return this.serial(async () => {
      const ids = []
      for (const s of await this.db.list('schedules'))
        if (s.on && s.config.event === event) {
          const id = await this.scheduled(s.id, s.id + '_' + unique, message)
          if (id) ids.push(id)
        }
      return ids
    })
  }
  async erase(key) {
    await this.db.change('runs', key, (r) => {
      check(r && terminal.includes(r.status), '請先停止任務')
      // Keep only a tombstone. Repeating the same idempotency key must never
      // recreate a previously acknowledged external operation.
      return { id: key, erased: true }
    })
  }
  async start(id, version, message = '', key = newId('r'), options = {}) {
    check(typeof key === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(key), '執行鍵無效')
    check(!(await this.db.get('settings', 'stop'))?.on, '已緊急停用')
    const f = await this.db.get('flows', id),
      v = f?.versions[version - 1]
    check(v && v.version === version, '找不到發布版本')
    compile(v.graph, this.host.policy)
    check(size(message) <= 32768, '輸入過長')
    const time = now()
    const run = await this.db.change('runs', key, (old) => {
      if (old) {
        check(!old.erased, '此執行鍵已使用且記錄已清除')
        check(
          old.flow === id &&
            old.version === version &&
            JSON.stringify(old.trigger.message) === JSON.stringify(message),
          '執行鍵衝突',
        )
        return old
      }
      return {
        id: key,
        flow: id,
        version,
        name: v.graph.name,
        trigger: { message: safeData(message), timestamp: new Date(time).toISOString() },
        created: time,
        updated: time,
        schedule: options.schedule,
        quiet: options.quiet,
        status: 'Queued',
        steps: {},
        cost: 0,
        stepMode: !!options.step,
        priority: limited(options.priority, 0, 9) ? options.priority : 0,
        history: [],
      }
    })
    this.host.wake?.()
    return run
  }
  async control(key, action, node) {
    const run = await this.db.change('runs', key, (r) => {
      check(r && !r.erased, '找不到執行記錄')
      const s = r.steps[node]
      if (action === 'cancel' && !terminal.includes(r.status)) r.status = 'Cancelled'
      else if (action === 'pause' && ['Running', 'Queued', 'WaitingApproval'].includes(r.status))
        r.status = 'Paused'
      else if (action === 'resume' && r.status === 'Paused') r.status = 'Queued'
      else if (
        action === 'retry' &&
        r.status === 'Failed' &&
        Object.values(r.steps).some((x) => x.status === 'Failed') &&
        !Object.values(r.steps).some((x) => x.uncertain)
      ) {
        for (const [id, x] of Object.entries(r.steps))
          if (x.status === 'Failed') r.steps[id] = { status: 'Pending', attempts: x.attempts }
        r.status = 'Queued'
        delete r.error
      } else if (action === 'approve' && r.status === 'WaitingApproval' && s?.status === 'WaitingApproval') {
        r.steps[node] = { ...s, status: 'Approved' }
        r.status = 'Queued'
      } else throw Error('目前狀態不允許此操作')
      r.history.push({ action, node, at: now() })
      r.updated = now()
      delete r.nextWake
      return r
    })
    if (action === 'cancel') {
      this.controllers.get(key)?.abort()
      this.host.cancel?.(key)
    }
    this.host.wake?.()
    return run
  }
  async stop(on) {
    await this.db.change('settings', 'stop', () => ({ on }))
    if (on)
      for (const r of await (this.db.active?.() ?? this.db.list('runs')))
        if (!terminal.includes(r.status)) await this.control(r.id, 'cancel').catch(() => {})
  }
  async tick({ background = false } = {}) {
    if (this.busy) return
    this.busy = true
    try {
      if ((await this.db.get('settings', 'stop'))?.on) return
      await this.serial(async () => {
        for (const s of await this.db.list('schedules')) {
          if (!s.on) continue
          if (!s.pending) {
            if (s.config.after) {
              const parent = await this.db.get('runs', s.config.after)
              if (parent && !parent.erased && !terminal.includes(parent.status)) continue
              if (parent?.status !== 'Completed') {
                await this.db.change(
                  'schedules',
                  s.id,
                  (current) => current && { ...current, on: false, error: '前置任務未成功或紀錄已清除' },
                )
                continue
              }
            } else if (!s.next || s.next > now()) continue
          }
          try {
            await this.scheduled(
              s.id,
              s.pending?.key || s.id + '_' + (s.config.after ? 'after' : s.next),
              s.pending?.message ?? s.config.message ?? '',
            )
          } catch (e) {
            this.host.notify?.('排程已暫停', s.name, String(e.message))
          }
        }
      })
      const runs = (await (this.db.active?.() ?? this.db.list('runs'))).filter((r) =>
        ['Running', 'Queued', 'WaitingApproval', 'Paused'].includes(r.status),
      )
      const queue = runs
        .filter((r) => !r.nextWake || r.nextWake <= now())
        .sort((a, b) => b.priority - a.priority || a.updated - b.updated)
        .filter((r) => ['Running', 'Queued'].includes(r.status) || now() - r.created > 86400000)
      const pending = []
      for (const r of queue) {
        if (this.work.size >= 3) break
        if (this.work.has(r.id)) continue
        const run = async () => {
          try {
            await this.advance(r.id)
          } catch (e) {
            await this.db.change('runs', r.id, (x) => {
              if (x && !x.erased && !terminal.includes(x.status)) {
                x.status = 'Failed'
                x.error = e.message
                x.updated = now()
              }
              return x
            })
          }
          if (this.host.notify) {
            const latest = await this.db.get('runs', r.id)
            if (latest?.status === 'Failed' && !muted(latest.quiet))
              this.host.notify('工作流執行失敗', latest.name, latest.error)
          }
        }
        const job = Promise.resolve()
          .then(() => (this.host.lock ? this.host.lock(r.id, run) : run()))
          .catch((e) => console.warn('工作流執行器', String(e.message).slice(0, 140)))
          .finally(() => this.work.delete(r.id))
        this.work.set(r.id, job)
        pending.push(job)
      }
      if (!background) await Promise.allSettled(pending)
    } finally {
      this.busy = false
    }
  }
  async advance(key) {
    // A cross-tab Web Lock (or the single Node worker) owns this run to completion of the batch.
    const r = await this.db.get('runs', key)
    if (
      !r ||
      r.erased ||
      (!['Running', 'Queued'].includes(r.status) && now() - r.created <= 86400000) ||
      terminal.includes(r.status)
    )
      return
    if (now() - r.created > 86400000)
      return this.db.change('runs', key, (x) =>
        !x || x.erased || terminal.includes(x.status) ? x : { ...x, status: 'Expired', updated: now() },
      )
    const f = await this.db.get('flows', r.flow),
      graph = f?.versions[r.version - 1]?.graph
    check(graph, '找不到發布版本')
    const { order, byId, incoming, outgoing } = compile(graph)
    const steps = r.steps,
      ready = [],
      waiting = []
    delete r.nextWake
    for (const id of order) {
      const s = steps[id],
        n = byId.get(id)
      if (done(s)) continue
      if (s?.status === 'Running' && irreversible.has(n.type)) {
        s.status = 'Failed'
        s.uncertain = true
        s.error = '操作結果未知，請先核對服務記錄'
      }
      if (s?.status === 'Failed') {
        r.status = 'Failed'
        r.error = s.error
        break
      }
      const edges = incoming.get(id)
      if (!edges.every((e) => done(steps[e.from]))) continue
      const selected = edges.filter((e) => active(e, steps[e.from]))
      if (edges.length && !selected.length) {
        steps[id] = { status: 'Skipped' }
        continue
      }
      if (s?.status === 'WaitingApproval') {
        waiting.push(id)
        continue
      }
      if (s?.wakeAt > now()) continue
      const inputs = selected.map((e) => steps[e.from].output)
      const env = {
        input: inputs.length === 1 ? inputs[0] : inputs,
        trigger: r.trigger,
        nodes: steps,
        character: { id: graph.character },
        workflow: { variables: graph.variables, run_id: key },
      }
      try {
        check(size(env.input) <= 131072, '前置輸入超過 128 KB，請先分批或摘要')
        let c =
          n.type === 'loop'
            ? { ...resolve({ ...n.config, template: null }, env), template: n.config.template }
            : n.type === 'mcp'
              ? { ...n.config, args: resolve(n.config.args || {}, env) }
              : resolve(n.config, env)
        if (n.type === 'resource' && c.template) {
          check(c.template === n.config.template, '不允許動態替換服務模板')
          c.uri = expandResource(c.template, c.params)
        }
        check(size(c) <= 131072, '節點輸入過大')
        safeData(c)
        if (['model', 'character', 'planner'].includes(n.type) && this.host.prepare) {
          this.host.policy?.(n, graph, c)
          c = safeData(await this.host.prepare(n, c, graph))
        }
        const info = this.host.policy?.(n, graph, c) || {}
        if (
          s?.status === 'Approved' &&
          (JSON.stringify(s.config) !== JSON.stringify(c) ||
            JSON.stringify(s.input) !== JSON.stringify(env.input))
        ) {
          steps[id] = {
            status: 'WaitingApproval',
            input: env.input,
            config: c,
            reason: '核准後設定已變更，需要重新確認。' + (info.confirm || ''),
          }
          waiting.push(id)
          continue
        }
        const prompt = info.confirm || n.type === 'approval' || n.breakpoint || r.stepMode
        if (prompt && s?.status !== 'Approved' && !s?.wakeAt) {
          steps[id] = {
            status: 'WaitingApproval',
            input: env.input,
            config: c,
            reason: info.confirm || c.message || '單步確認',
          }
          waiting.push(id)
          continue
        }
        if (n.type === 'delay' && !s?.wakeAt) {
          check(limited(c.seconds, 1, 82800), '等待時間需為 1–82800 秒')
          steps[id] = { status: 'Pending', wakeAt: now() + c.seconds * 1000 }
          continue
        }
        if (['model', 'character', 'planner'].includes(n.type)) {
          if (ready.length) break
          const reason = await this.host.preflight?.(n, c, graph)
          if (reason) {
            r.status = 'Paused'
            r.error = reason
            break
          }
          if (r.cost + c.cost > graph.budget) {
            r.status = 'Paused'
            r.error = '本次預算不足，請調整後重新發布'
            break
          }
          const reserved = await this.db.change('settings', 'budget', (b) => {
            b = b || { limit: 0, used: 0 }
            if (b.day !== day()) {
              b.day = day()
              b.used = 0
            }
            if (b.used + c.cost <= b.limit) {
              b.used += c.cost
              b.last = key + '_' + id
            } else b.last = ''
            return b
          })
          if (!reserved.last) {
            r.status = 'Paused'
            r.error = '今日預算不足'
            break
          }
          r.cost += c.cost
        }
        ready.push({ id, n, c, env, info })
        if (ready.length === (r.stepMode ? 1 : 4) || ['model', 'planner', 'character'].includes(n.type)) break
      } catch (e) {
        steps[id] = { status: 'Failed', error: e.message }
        r.status = 'Failed'
        r.error = e.message
        break
      }
    }
    if (!['Paused', 'Failed'].includes(r.status)) {
      r.status = ready.length
        ? 'Running'
        : waiting.length
          ? 'WaitingApproval'
          : order.every((id) => done(steps[id]))
            ? 'Completed'
            : 'Running'
      delete r.error
    }
    if (r.status === 'Running' && !ready.length) {
      const timers = Object.values(steps)
        .filter((s) => s.wakeAt > now())
        .map((s) => s.wakeAt)
      if (timers.length) r.nextWake = Math.min(...timers)
    }
    if (r.status === 'Running')
      for (const { id, n, c, env } of ready) {
        steps[id] = {
          status: 'Running',
          start: now(),
          attempts: (steps[id]?.attempts || 0) + 1,
          input: env.input,
          source: c.tool || c.server || n.type,
          model: c.destination?.model || c.provider || undefined,
          params:
            n.type === 'mcp'
              ? c.args
              : n.type === 'resource'
                ? { uri: c.uri }
                : n.type === 'prompt'
                  ? { name: c.name, args: c.args }
                  : undefined,
        }
      }
    const saved = await this.db.change('runs', key, (x) => {
      if (
        !x ||
        x.erased ||
        !['Queued', 'Running'].includes(x.status) ||
        x.history.length !== r.history.length
      )
        return x
      if (size(r) > 2097152)
        return { ...x, status: 'Failed', error: '執行紀錄超過 2 MB，請減少資料量', updated: now() }
      return { ...r, updated: now() }
    })
    if (saved?.status !== 'Running' || saved.history.length !== r.history.length || !ready.length) return
    const ctl = new AbortController()
    this.controllers.set(key, ctl)
    try {
      await Promise.all(
        ready.map(async ({ id, n, c, env }) => {
          const state = steps[id],
            signal = AbortSignal.any([ctl.signal, AbortSignal.timeout((n.timeout || 30) * 1000)])
          let dispatched = false
          try {
            for (let attempt = 0; ; attempt++) {
              try {
                signal.throwIfAborted()
                const current = await this.db.get('runs', key)
                check(
                  current &&
                    !current.erased &&
                    current.status !== 'Cancelled' &&
                    !(await this.db.get('settings', 'stop'))?.on,
                  '已取消',
                )
                this.host.policy?.(n, graph, c)
                dispatched = true
                const output =
                  n.type === 'delay'
                    ? env.input
                    : external.has(n.type)
                      ? await Promise.race([
                          this.host.invoke(n, c, env, graph, signal),
                          new Promise((_, no) =>
                            signal.addEventListener('abort', () => no(Error('已逾時或取消')), { once: true }),
                          ),
                        ])
                      : executeLocal(n.type, c, env)
                check(output !== undefined && size(output) <= 131072, '輸出為空或超出 128 KB')
                state.output = safeData(output)
                state.status = 'Completed'
                break
              } catch (e) {
                if (!e.transient || attempt >= (n.retries || 0) || irreversible.has(n.type)) throw e
                await delay(250 * 2 ** attempt, signal)
                state.attempts++
              }
            }
          } catch (e) {
            state.error = String(e.message || '執行失敗').slice(0, 240)
            state.uncertain = dispatched && irreversible.has(n.type)
            state.status = outgoing.get(id).some((e) => e.when === 'error') ? 'Handled' : 'Failed'
            if (state.status === 'Handled') state.output = { error: state.error }
          }
          state.ms = now() - state.start
          if (['model', 'character', 'planner'].includes(n.type)) {
            if (state.output?.usage) state.usage = state.output.usage
            if (state.output?.model) state.model = state.output.model
            state.cost = c.cost
          }
          await this.db.change('runs', key, (x) => {
            if (!x || x.erased) return x
            x.steps[id] = state
            x.updated = now()
            if (size(x) > 2097152)
              x.steps[id] = {
                status: 'Failed',
                error: '執行紀錄超過 2 MB，請減少資料量',
                source: state.source,
                ms: state.ms,
                uncertain: dispatched && irreversible.has(n.type),
              }
            if (x.status === 'Running' && x.steps[id].status === 'Failed') {
              x.status = 'Failed'
              x.error = x.steps[id].error
            }
            return x
          })
        }),
      )
    } finally {
      this.controllers.delete(key)
    }
    this.host.wake?.()
  }
}

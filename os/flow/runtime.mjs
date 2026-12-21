import { reserve, recordUsage } from './costs.mjs'
import { parseOutput } from './structured.mjs'
import { checkSubscription } from './events.mjs'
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
  runLimits,
  demand,
  isModelNode,
} from './graph.mjs'

const terminal = ['Cancelled', 'Completed', 'Failed', 'Expired']
const now = () => Date.now()
const deadline = (r) => r.expiresAt ?? r.created + 86400000
const expired = (r) => now() >= deadline(r)
const expire = (r) => withdraw({ ...r, status: 'Expired', error: '已超出本次執行時間上限', updated: now() })
// Authenticate via the existing workspace first. This challenge only binds
// a decision to one displayed, immutable step. A second review supersedes it.
// The raw token stays in the confirmation dialog, never the trace or a URL.
const reviewLifetime = 5 * 60_000
const staleReview = '確認已失效，請重新開啟並核對本次操作'
function reviewFacts(r, node) {
  const s = r?.steps?.[node]
  check(
    validId(node) && r?.status === 'WaitingApproval' && !r.erased && s?.status === 'WaitingApproval',
    '這一步已處理或不在等待確認',
  )
  check(!expired(r), '已超出本次執行時間上限')
  const facts = [r.id, r.flow, r.version, node, s.reason, s.config, s.input]
  if (s.selection) facts.push(s.selection)
  return JSON.stringify(facts)
}
async function reviewDigest(token, facts, opened, until) {
  check(typeof token === 'string' && /^p[a-f0-9]{32}$/.test(token), staleReview)
  const bytes = new TextEncoder().encode(JSON.stringify([token, facts, opened, until]))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
function withdraw(r) {
  for (const s of Object.values(r.steps || {})) {
    if (s.status === 'Approved') s.status = 'WaitingApproval'
    delete s.review
    delete s.grant
  }
  return r
}
const validWindow = (stamp, at = now()) =>
  stamp &&
  Number.isSafeInteger(stamp.opened) &&
  Number.isSafeInteger(stamp.until) &&
  stamp.opened <= at &&
  at < stamp.until &&
  stamp.until <= stamp.opened + reviewLifetime
const accountFor = (usage, n, c, limits) => {
  const next = { ...usage }
  const labels = { steps: '步數', toolCalls: '工具呼叫次數', outputTokens: '模型輸出 Token' }
  for (const [k, amount] of Object.entries(demand(n, c))) {
    next[k] = (usage?.[k] || 0) + amount
    check(Number.isSafeInteger(next[k]) && next[k] <= limits[k], '已達本次' + labels[k] + '上限')
  }
  return next
}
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
    check(!f.versions[version - 1].graph.nodes.some((n) => n.type === 'table'), '戰役助理必須手動執行')
    const next = validateSchedule(config)
    if (Object.hasOwn(config, 'source')) {
      check(this.host.nativeEvents, '此主機未連接餘溫應用事件')
      checkSubscription(config, f.versions[version - 1].graph)
    }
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
        if (s.on && !s.config.source && s.config.event === event) {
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
    if (v.graph.nodes.some((n) => n.type === 'table')) {
      check(
        options.manual === true && !options.schedule && this.host.localArchives === true,
        '戰役助理需要本機手動啟動',
      )
      check(typeof message === 'string' && message.length <= 80, '搜尋關鍵字最多 80 字')
    }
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
        expiresAt: time + runLimits(v.graph).seconds * 1000,
        usage: { steps: 0, toolCalls: 0, outputTokens: 0 },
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
  async review(key, node) {
    const prior = await this.db.get('runs', key)
    const facts = reviewFacts(prior, node)
    const token = newId('p'),
      opened = now(),
      until = Math.min(deadline(prior), opened + reviewLifetime)
    const digest = await reviewDigest(token, facts, opened, until)
    const r = await this.db.change('runs', key, (r) => {
      check(reviewFacts(r, node) === facts && validWindow({ opened, until }), staleReview)
      r.steps[node].review = { digest, opened, until }
      return r
    })
    const { input, config, reason } = r.steps[node]
    return copy({
      id: r.id,
      flow: r.flow,
      version: r.version,
      node,
      input,
      config,
      reason,
      token,
      opened,
      until,
    })
  }
  async control(key, action, node, ticket, choice) {
    // Recheck both inside the atomic change. No stale tab can overwrite a
    // cancellation, consume a replacement request or approve new inputs.
    let facts, proof
    if (action !== 'approve') node = undefined
    if (action === 'approve') {
      const pending = await this.db.get('runs', key)
      facts = reviewFacts(pending, node)
      const stamp = pending.steps[node].review
      check(validWindow(stamp), staleReview)
      proof = await reviewDigest(ticket, facts, stamp.opened, stamp.until)
    }
    const run = await this.db.change('runs', key, (r) => {
      check(r && !r.erased, '找不到執行記錄')
      if (action !== 'cancel' && !terminal.includes(r.status) && expired(r)) return expire(r)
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
        check(
          reviewFacts(r, node) === facts && validWindow(s.review) && s.review.digest === proof,
          staleReview,
        )
        let selection
        if (s.selection || choice !== undefined) {
          check(typeof this.host.bindSelection === 'function', '此工作區無法確認選取內容')
          selection = this.host.bindSelection(key, node, ticket, choice)
          check(selection?.kind && (!s.selection || selection.kind === s.selection), staleReview)
        }
        s.grant = { opened: s.review.opened, until: s.review.until, ...(selection ? { selection } : {}) }
        s.status = 'Approved'
        delete s.review
        r.status = 'Queued'
      } else throw Error('目前狀態不允許此操作')
      if (action !== 'approve') withdraw(r)
      r.history.push({
        action,
        node,
        at: now(),
        ...(action === 'approve' ? { reviewedAt: s.grant.opened } : {}),
        ...(action === 'approve' && s.grant.selection?.kind === 'calendar'
          ? { selectedEvents: s.grant.selection.keys.length }
          : {}),
      })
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
        .filter((r) => expired(r) || !r.nextWake || r.nextWake <= now())
        .sort((a, b) => b.priority - a.priority || a.updated - b.updated)
        .filter((r) => ['Running', 'Queued'].includes(r.status) || expired(r))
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
      (!['Running', 'Queued'].includes(r.status) && !expired(r)) ||
      terminal.includes(r.status)
    )
      return
    if (expired(r))
      return this.db.change('runs', key, (x) =>
        !x || x.erased || terminal.includes(x.status) ? x : expire(x),
      )
    const f = await this.db.get('flows', r.flow),
      graph = f?.versions[r.version - 1]?.graph
    check(graph, '找不到發布版本')
    const { order, byId, incoming, outgoing } = compile(graph)
    const limits = runLimits(graph)
    let allocation = r.usage
    // Reconstruct counters for runs created before usage accounting was added.
    if (!allocation) {
      for (const [id, step] of Object.entries(r.steps)) {
        const n = byId.get(id)
        for (let i = 0; i < (step.attempts || 0); i++)
          allocation = accountFor(allocation, n, n.config, limits)
      }
    }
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
        if (isModelNode(n))
          check(
            JSON.stringify(c.outputSchema) === JSON.stringify(n.config.outputSchema),
            '模型輸出格式不可動態替換',
          )
        if (isModelNode(n) && ready.length) break
        if (isModelNode(n) && this.host.prepare) {
          this.host.policy?.(n, graph, c)
          c = safeData(await this.host.prepare(n, c, graph))
        }
        const info = this.host.policy?.(n, graph, c) || {}
        if (isModelNode(n))
          check(c.maxTokens === n.config.maxTokens && c.cost === n.config.cost, '模型估算或輸出上限已改變')
        let nextAllocation
        try {
          nextAllocation = accountFor(allocation, n, c, limits)
        } catch (e) {
          if (ready.length) break
          throw e
        }
        if (
          s?.status === 'Approved' &&
          (!validWindow(s.grant) ||
            (info.selection && s.grant.selection?.kind !== info.selection) ||
            JSON.stringify(s.config) !== JSON.stringify(c) ||
            JSON.stringify(s.input) !== JSON.stringify(env.input))
        ) {
          steps[id] = {
            status: 'WaitingApproval',
            ...(info.selection ? { selection: info.selection } : {}),
            input: env.input,
            config: c,
            reason:
              (validWindow(s.grant) ? '核准後設定已變更，需要重新確認。' : '核准已到期，請重新確認。') +
              (info.confirm || ''),
            attempts: s.attempts || 0,
          }
          waiting.push(id)
          continue
        }
        const prompt = info.confirm || n.type === 'approval' || n.breakpoint || r.stepMode
        if (prompt && s?.status !== 'Approved' && !s?.wakeAt) {
          steps[id] = {
            status: 'WaitingApproval',
            ...(info.selection ? { selection: info.selection } : {}),
            input: env.input,
            config: c,
            reason: info.confirm || c.message || '單步確認',
            attempts: s?.attempts || 0,
          }
          waiting.push(id)
          continue
        }
        if (n.type === 'delay' && !s?.wakeAt) {
          check(limited(c.seconds, 1, 82800), '等待時間需為 1–82800 秒')
          steps[id] = { status: 'Pending', wakeAt: now() + c.seconds * 1000 }
          continue
        }
        let reservation
        if (isModelNode(n)) {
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
          // Quoting or checking an external wallet may have outlived the
          // review or a pause from a different window. Recheck before
          // reserving any local budget as well as just before dispatch.
          const latest = await this.db.get('runs', key)
          if (
            !latest ||
            latest.erased ||
            !['Running', 'Queued'].includes(latest.status) ||
            latest.history.length !== r.history.length
          )
            return
          if (expired(r)) break
          if (s?.status === 'Approved' && !validWindow(s.grant)) {
            steps[id] = {
              status: 'WaitingApproval',
              input: env.input,
              config: c,
              attempts: s.attempts || 0,
              reason: '核准已到期，請重新確認。' + (info.confirm || ''),
            }
            waiting.push(id)
            continue
          }
          const reserved = await this.db.change('settings', 'budget', (b) => reserve(b, c))
          if (!reserved.last) {
            r.status = 'Paused'
            r.error = '今日預算不足'
            break
          }
          reservation = reserved.last
          r.cost += c.cost
        }
        allocation = nextAllocation
        ready.push({ id, n, c, env, reservation, approved: s?.status === 'Approved', grant: s?.grant })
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
    if (['Failed', 'Paused'].includes(r.status)) withdraw(r)
    if (r.status === 'Running' && !ready.length) {
      const timers = Object.values(steps)
        .filter((s) => s.wakeAt > now())
        .map((s) => s.wakeAt)
      if (timers.length) r.nextWake = Math.min(...timers)
    }
    if (r.status === 'Running' && allocation) r.usage = allocation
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
      if (expired(x)) return expire(x)
      if (size(r) > 2097152)
        return { ...x, status: 'Failed', error: '執行紀錄超過 2 MB，請減少資料量', updated: now() }
      return { ...r, updated: now() }
    })
    if (saved?.status !== 'Running' || saved.history.length !== r.history.length || !ready.length) return
    const ctl = new AbortController()
    this.controllers.set(key, ctl)
    try {
      await Promise.all(
        ready.map(async ({ id, n, c, env, reservation, approved, grant }) => {
          const state = steps[id]
          const remaining = Math.max(0, deadline(r) - now())
          const nodeLimit = (n.timeout || 30) * 1000
          const timer = AbortSignal.timeout(Math.min(remaining, nodeLimit))
          const signal = AbortSignal.any([ctl.signal, timer])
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
                check(!expired(current), '已超出本次執行時間上限')
                check(
                  current.status === 'Running' && current.history.length === r.history.length,
                  '工作流已暫停或變更',
                )
                if (approved) check(validWindow(grant), staleReview)
                this.host.policy?.(n, graph, c)
                if (attempt) {
                  await this.db.change('runs', key, (x) => {
                    check(x && x.status === 'Running' && !expired(x), '工作流已停止或逾時')
                    x.usage = accountFor(x.usage, n, c, limits)
                    x.steps[id].attempts++
                    return x
                  })
                  state.attempts++
                }
                signal.throwIfAborted()
                dispatched = true
                const output =
                  n.type === 'delay'
                    ? env.input
                    : external.has(n.type)
                      ? await Promise.race([
                          this.host.invoke(n, c, env, graph, signal, approved, grant),
                          new Promise((_, no) =>
                            signal.addEventListener('abort', () => no(Error('已逾時或取消')), { once: true }),
                          ),
                        ])
                      : executeLocal(n.type, c, env)
                if (c.wallet && isModelNode(n)) {
                  check(
                    c.destination?.source === 'warmth' &&
                      /^wf[a-f0-9]{32}$/.test(output?.receipt?.ref) &&
                      limited(output.receipt.amount, 1, c.cost),
                    '請核對錢包紀錄',
                  )
                  state.receipt = output.receipt
                  delete output.receipt
                }
                check(output !== undefined && size(output) <= 131072, '輸出為空或超出 128 KB')
                if (
                  isModelNode(n) &&
                  limited(output?.usage?.input, 0, Number.MAX_SAFE_INTEGER) &&
                  limited(output?.usage?.output, 0, Number.MAX_SAFE_INTEGER)
                )
                  state.usage = { input: output.usage.input, output: output.usage.output }
                const verified = isModelNode(n) ? parseOutput(c, output) : output
                check(size(verified) <= 131072, '結構化輸出超出 128 KB')
                state.output = safeData(verified)
                state.status = 'Completed'
                break
              } catch (e) {
                if (!e.transient || attempt >= (n.retries || 0) || irreversible.has(n.type)) throw e
                signal.throwIfAborted()
                await delay(250 * 2 ** attempt, signal)
              }
            }
          } catch (e) {
            if (
              c.wallet &&
              isModelNode(n) &&
              c.destination?.source === 'warmth' &&
              /^wf[a-f0-9]{32}$/.test(e.receipt?.ref) &&
              limited(e.receipt.amount, 1, c.cost)
            )
              state.receipt = { amount: e.receipt.amount, ref: e.receipt.ref }
            state.error = String(e.message || '執行失敗').slice(0, 240)
            state.uncertain = dispatched && irreversible.has(n.type)
            state.status = outgoing.get(id).some((e) => e.when === 'error') ? 'Handled' : 'Failed'
            if (state.status === 'Handled') state.output = { error: state.error }
          }
          // 計時器可能比 Date.now() 先到達期限。以先觸發的訊號區分整體到期、單步逾時及取消。
          const runTimedOut = remaining <= nodeLimit && timer.aborted && signal.reason === timer.reason
          state.ms = now() - state.start
          if (['model', 'character', 'planner'].includes(n.type)) {
            if (state.output?.model) state.model = state.output.model
            state.cost = c.cost
          }
          await this.db.change('runs', key, (x) => {
            if (!x || x.erased) return x
            // A different window can pause, cancel or resume while a local
            // calendar read is in flight. Recheck in the same transaction
            // as the write. Discard the late data and ask anew on resume.
            if (n.type === 'calendar' && grant?.selection?.kind === 'calendar') {
              const live = x.steps[id]
              if (
                live?.status !== 'Running' ||
                live.start !== state.start ||
                live.attempts !== state.attempts
              )
                return x
              if (
                x.status !== 'Running' ||
                x.history.length !== r.history.length ||
                expired(x) ||
                !validWindow(grant)
              ) {
                x.steps[id] = {
                  status: terminal.includes(x.status) && x.status !== 'Failed' ? 'Skipped' : 'Pending',
                  attempts: state.attempts,
                }
                x.updated = now()
                if (!terminal.includes(x.status) && expired(x)) return expire(x)
                return x
              }
            }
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
            if (!terminal.includes(x.status) && (expired(x) || (runTimedOut && deadline(x) === deadline(r))))
              return expire(x)
            if (x.status === 'Running' && x.steps[id].status === 'Failed') {
              x.status = 'Failed'
              x.error = x.steps[id].error
            }
            return x
          })
          if (reservation)
            await this.db.change('settings', 'budget', (b) => recordUsage(b, reservation, state))
        }),
      )
    } finally {
      this.controllers.delete(key)
    }
    this.host.wake?.()
  }
}

// All clocks here are server timestamps in the selected job's receipt.
// The final event of a periodic run may already contain tomorrow's due
// date. Only the dispatch itself carries the due date used for latency.
const categories = ['scheduled', 'delivery', 'processing', 'overall', 'handoff', 'retryWait', 'dueToResult', 'recovery']
const counters = ['dispatched', 'claimed', 'retry', 'failed', 'taken', 'expired', 'recalled',
  'paused', 'cancelled', 'resumed', 'cloudDone', 'deviceDone']
export function distribution(ms) {
  if (!ms.length) return { count: 0, medianMs: null, p95Ms: null, maxMs: null }
  const sorted = ms.slice().sort((a, b) => a - b)
  const rank = fraction => sorted[Math.ceil(fraction * sorted.length) - 1]
  return { count: ms.length, medianMs: rank(.5), p95Ms: ms.length >= 20 ? rank(.95) : null, maxMs: sorted.at(-1) }
}

export function analyze(trace) {
  const samples = Object.fromEntries(categories.map(key => [key, []]))
  const counts = Object.fromEntries(counters.map(key => [key, 0]))
  const notes = []
  const rows = trace.events
  let partial = !!rows.length && (rows[0].revision !== 1 || rows[0].event !== 'submitted' ||
    rows.at(-1).revision !== trace.revision)
  // Only an uninterrupted series of server receipts can measure the full
  // wait. Its scope is one scheduled occurrence, not one delivery attempt.
  let previous, pending, cycle, longest
  const finishes = []
  for (const event of rows) {
    const note = {}
    notes.push(note)
    const finish = {}
    finishes.push(finish)
    const at = Date.parse(event.at)
    const due = Date.parse(event.due)
    const record = (category, ms, target = note) => {
      if (!Number.isSafeInteger(ms) || ms < 0) {
        partial = true
        return
      }
      samples[category].push(ms)
      target[category] = ms
    }
    if (previous && (event.revision !== previous.revision + 1 || at < Date.parse(previous.at))) {
      previous = pending = cycle = undefined
      partial = note.gap = true
    }
    const { source, event: kind } = event
    if (kind === 'completed') {
      if (source === 'cloud') counts.cloudDone++
      if (source === 'device') counts.deviceDone++
    } else if (counters.includes(kind)) counts[kind]++

    if (kind === 'dispatched' && source === 'cloud') {
      const sameOccurrence = previous?.state === 'queued' && Date.parse(previous.due) === due &&
        previous.completed === event.completed
      if (previous?.event === 'retry' && previous.source === source && sameOccurrence) {
        record('retryWait', at - Date.parse(previous.at))
        if (cycle) cycle.retries++
      } else {
        cycle = undefined
        if (previous?.event === 'resumed') note.resumed = true
        else if (sameOccurrence && (previous.event === 'submitted' && previous.source === 'owner' ||
                 previous.event === 'completed' && previous.source === source)) {
          record('scheduled', at - due)
          if (note.scheduled != null) cycle = { first: at, due, completed: event.completed, retries: 0 }
        } else partial = note.gap = true
      }
      pending = { source, start: at, due, completed: event.completed }
    } else if (kind === 'claimed' && source === 'cloud') {
      if (pending?.source === source && pending.due === due && pending.completed === event.completed && pending.claimed == null) {
        record('delivery', at - pending.start)
        pending.claimed = at
      } else {
        // A truncated receipt can start with a claim. The claim-to-result
        // interval is still observable, but the dispatch time is not.
        partial = note.gap = true
        cycle = undefined
        pending = { source, claimed: at, due, completed: event.completed }
      }
    } else if (kind === 'taken' && source === 'device' && event.receipt) {
      cycle = undefined
      pending = { source, start: at, receipt: event.receipt, completed: event.completed }
    } else {
      if (kind === 'completed') {
        const same = pending?.source === source && pending.completed + 1 === event.completed
        if (same && source === 'cloud' && pending.claimed != null) {
          record('processing', at - pending.claimed)
          if (pending.start != null) record('overall', at - pending.start)
          if (cycle && cycle.due === pending.due && cycle.completed === pending.completed) {
            // A recurring job may already have advanced its next due date
            // in this completion row. Always use the original dispatch.
            record('dueToResult', at - cycle.due, finish)
            if (cycle.retries) record('recovery', at - cycle.first, finish)
            // Partition a *single* completed occurrence. Adding per-stage
            // maxima would silently mix slow phases from different runs.
            // Ties show the most recent run, first in the visible list.
            if (finish.dueToResult != null && (!longest || finish.dueToResult >= longest.total)) {
              longest = {
                index: finishes.length - 1, total: finish.dueToResult,
                scheduled: cycle.first - cycle.due, retries: cycle.retries,
                beforeSuccess: pending.start - cycle.first,
                delivery: pending.claimed - pending.start, processing: at - pending.claimed,
              }
            }
          }
        } else if (same && source === 'device' && pending.receipt === event.receipt) {
          record('handoff', at - pending.start)
        } else partial = note.gap = true
      }
      // A retry keeps the original due date only when that failed attempt
      // belongs to the same occurrence. Never bridge pauses or handoffs.
      if (kind === 'retry' && source === 'cloud') {
        if (pending?.source !== source || pending.due !== due || pending.completed !== event.completed) {
          partial = note.gap = true
          cycle = undefined
        }
      } else cycle = undefined
      pending = undefined
    }
    previous = event
  }
  // Explicit projection. No names, identifiers, receipt numbers, payloads,
  // results or absolute times are required to describe these intervals.
  const report = {
    format: 'warmth.flow.timing.v1',
    coverage: !rows.length ? 'empty' : partial ? 'partial' : 'complete',
    actions: rows.length,
    counts,
    intervals: Object.fromEntries(categories.map(key => [key, distribution(samples[key])])),
  }
  return { report, notes, finishes, longest }
}

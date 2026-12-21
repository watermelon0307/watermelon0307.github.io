// Loopback, actual application identity and digest implementation.
// Do not send data to Storage. Record latency without device-specific assertions.
import { withAngel } from './angel-fixture.mjs'
import assert from 'node:assert/strict'
await withAngel(async (page) => {
  const report = await page.evaluate(async () => {
    const [{ compareNotes }] = await Promise.all([
      import('/yw-cloud-notes.mjs'),
      import('/os/notes-merge.js'),
    ])
    const { current } = window.__yuwenLocal.mergeAccess()
    const encode = new TextEncoder()
    const hash = async (text) => {
      const data = new Uint8Array(await crypto.subtle.digest('SHA-256', encode.encode(text)))
      return Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('')
    }
    const reports = []
    for (const [size, len] of [
      [80, 60],
      [1800, 400],
      [1800, 1400],
    ]) {
      const sample = '窗外的藍花還在。'.repeat(Math.ceil(len / 8))
      const make = (prefix) =>
        JSON.stringify({
          v: 2,
          folders: [],
          tags: [],
          tpls: [],
          notes: Array.from({ length: size }, (_, i) => ({
            id: 'probe_' + i,
            title: '讀書筆記 · ' + i,
            pin: false,
            del: 0,
            lock: false,
            arch: false,
            blocks: [{ id: 'p' + i, t: 'p', v: prefix + sample + i }],
          })),
        })
      let raw = make('local')
      const incoming = make('cloud')
      const host = {
        read: () => raw,
        write: (v) => {
          raw = v
        },
        now: () => Date.now(),
        hash,
        current,
        valid: WarmthNoteMerge.valid,
      }
      const stamp = performance.now()
      const result = await compareNotes(host, incoming, 2)
      const compared = performance.now()
      const same = result.current()
      const read = performance.now()
      const parts = result.entries.slice(0, 25).map((r) => r.stamp)
      const changed = result.apply(parts)
      const end = performance.now()
      reports.push({
        size,
        len,
        offered: result.entries.length,
        compared: Math.round(compared - stamp),
        verify: Math.round(read - compared),
        write: Math.round(end - read),
        same,
        added: changed.notes,
        final: JSON.parse(raw).notes.length,
        used: !result.current(),
      })
    }
    return reports
  })
  for (const r of report) {
    assert.equal(r.offered, r.size)
    assert.equal(r.final, r.size + 25)
    assert(r.used && r.same)
    assert.equal(r.added, 25)
  }
  console.log(JSON.stringify(report))
})

// Actor selection stays tied to the consenting generation, including
// when a character card is re-imported with the same name and birthday.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
await withAngel(
  async (page) => {
    const result = await page.evaluate(async () => {
      const a = 'lake',
        peer = 'lake-2',
        castTool = await import('./os/stage/cast.mjs')
      sim.now = Date.now() - 86400000
      const add = (id) => angelAdd(id, { proactiveOff: true, persona: '紅色紙船' })
      add(a)
      add(peer)
      const path = 'core/stage',
        id = crypto.randomUUID(),
        get = () => api(path + '/' + id)
      const actors = () => api(path + '/actors')
      const { db } = YWVecMemApp
      const first = await actors()
      const assignment = (entry, role) => ({
        role,
        cid: entry.id,
        name: entry.name,
        created: entry.createdAt,
        look: '',
        ...(entry.actorKey ? { actorKey: entry.actorKey } : {}),
      })
      const cast = [
        assignment(
          first.find((x) => x.id === a),
          'w',
        ),
        assignment(
          first.find((x) => x.id === peer),
          'x',
        ),
      ]
      const script = {
        format: 'warmth.stage/1',
        roles: [
          { id: 'w', name: '水滴', part: '看著遠方' },
          { id: 'x', name: '海風', part: '吹過書頁' },
        ],
        scenes: [
          {
            id: 'one',
            title: '早晨',
            set: 'coast',
            exit: 'end',
            choices: [],
            lines: [{ role: 'w', text: '今天港口很安靜。', feeling: 'happy' }],
          },
        ],
      }
      const body = { script, id, cast, title: '重逢', version: 0, rev: 0 }
      const row = await api(path, body)
      const checks = { accepted: row.cast.length === 2 }
      const current = await api(path + '/' + id + '/step', {
        rev: row.rev,
        version: 0,
        action: 'start',
        key: crypto.randomUUID(),
      })
      const W = { api: async (url, opts) => api(url.slice(5), opts?.body) }
      const deny = async (fn) => {
        try {
          await fn()
          return false
        } catch (e) {
          return /role_permission/.test(e.message)
        }
      }
      const original = (await get()).cast.find((p) => p.cid === a)
      checks.before = (await castTool.identity(W, original, true)).excerpt === '紅色紙船'
      const saved = JSON.stringify((await get()).script)
      await api('characters/' + a, {}, 'DELETE')
      checks.deleted = (await get()).cast.length === 1
      add(a)
      const rebuilt = (await actors()).find((x) => x.id === a)
      checks.recycled = rebuilt.name === original.name && rebuilt.createdAt === original.created
      const replay = await get()
      checks.other = replay.cast.some((x) => x.cid === peer)
      checks.text =
        JSON.stringify(replay.script) === saved && replay.position.version === current.position.version
      checks.hidden = !replay.cast.some((x) => x.cid === a) && replay.missing === 1
      checks.stale = await deny(() => castTool.identity(W, original, true))
      const savedAgain = { ...body, version: replay.position.version, rev: replay.rev }
      checks.rebind = await deny(() => api(path, savedAgain))
      const newer = assignment(rebuilt, 'w')
      const old = { ...original }
      delete old.actorKey
      checks.unmarked = await deny(() => castTool.identity(W, old))
      if (checks.rebind) {
        const fresh = await api(path, { ...savedAgain, cast: [newer, cast[1]] })
        checks.fresh = fresh.cast.length === 2 && !!(await castTool.identity(W, newer))
        checks.portable = !JSON.stringify(await api(path + '/' + id + '/festival')).includes(newer.actorKey)
        await api('characters/' + a, {}, 'DELETE')
        add(a)
        checks.twice = (await deny(() => castTool.identity(W, newer))) && (await get()).missing === 1
      }
      checks.noModel = sim.calls === 0
      return checks
    })
    const failures = Object.keys(result).filter((k) => result[k] !== true)
    console.log('stage role guard', Object.keys(result).length, JSON.stringify(failures))
    assert.deepEqual(failures, [])
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
)

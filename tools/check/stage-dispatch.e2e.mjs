// Local inference double. Verify the API response, not only UI filtering.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'

await withAngel(
  async (page) => {
    const checks = await page.evaluate(async () => {
      const id = 'test_role',
        log = [],
        original = Date.now() - 900000,
        marker = 'LOCAL_PRIVATE_DRAFT'
      sim.now = original
      const add = () => angelAdd(id, { proactiveOff: true, persona: '報導海岸的氣象記者' })
      const replace = async () => {
        await api('characters/' + id, {}, 'DELETE')
        add()
      }
      add()
      let release,
        entered,
        mode = ''
      sim.model = {
        name: 'test-only',
        model: 'draft-a',
        stream: async (req) => {
          log.push(JSON.stringify(req.messages))
          if (mode) {
            await new Promise((ok) => {
              release = ok
              entered()
            })
            if (mode === 'error') throw Error(marker)
          }
          return marker
        },
      }
      const request = async () => {
        const ch = (await api('core/stage/actors')).find((x) => x.id === id)
        const { route } = await api('ai/design?characterId=' + id)
        return {
          characterId: id,
          stageActor: { created: ch.createdAt, actorKey: ch.actorKey },
          expectedRoleName: ch.name,
          expectedRoute: route,
          system: '氣象廣播',
          prompt: '今天海風如何？',
        }
      }
      const post = async (body) => {
        const r = await fetch('/api/ai/design', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        return { status: r.status, body: await r.json() }
      }
      const denied = (r) =>
        r.status === 409 && r.body.why === 'role_permission' && !JSON.stringify(r.body).includes(marker)
      const first = await request(),
        valid = await post(first)
      const tests = {
        first: valid.status === 200 && valid.body.text === marker,
        private: !log.some((s) => s.includes(first.stageActor.actorKey)),
      }
      if (!tests.first) return { status: valid.status, why: valid.body.why, ...tests }
      async function delayed(kind) {
        const next = await request(),
          started = new Promise((ok) => {
            entered = ok
          })
        mode = kind
        const response = post(next)
        if ((await Promise.race([started.then(() => true), response.then(() => false)])) === false)
          return false
        await replace()
        release()
        const r = await response
        mode = ''
        return denied(r)
      }
      tests.late = await delayed('value')
      tests.stale = denied(await post(first))
      tests.legacy = denied(await post({ ...first, stageActor: { created: first.stageActor.created } }))
      tests.early = log.length === 2
      tests.failure = await delayed('error')
      const newer = await request()
      tests.canSelect =
        newer.stageActor.actorKey !== first.stageActor.actorKey && (await post(newer)).status === 200
      tests.exact = log.length === 4
      return tests
    })
    console.log('stage dispatch', JSON.stringify(checks))
    assert.deepEqual(
      Object.keys(checks).filter((k) => checks[k] !== true),
      [],
    )
  },
  { width: 390, height: 844 },
)

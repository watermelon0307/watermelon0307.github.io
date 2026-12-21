// A local wardrobe can review only live scripts linked to that exact role.
// Neither another cast, a hidden folder nor a stage cue may leak into the list.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
await withAngel(
  async (page) => {
    const info = await page.evaluate(async () => {
      sim.now = Date.now() - 86400000
      const add = (id) => angelAdd(id, { proactiveOff: true, persona: 'PRIVATE_EXCERPT' })
      const cid = 'reader',
        peer = 'reader-2',
        look = 'f'.repeat(32),
        other = '1'.repeat(32)
      add(cid)
      add(peer)
      async function create(title, actor = cid, outfit = look) {
        const a = (await api('core/stage/actors')).find((x) => x.id === actor)
        const script = {
          format: 'warmth.stage/1',
          roles: [{ id: 'a', name: '報時員', part: 'PRIVATE_DIRECTION' }],
          scenes: [
            {
              id: 'pier',
              title: '海',
              set: 'coast',
              exit: 'end',
              choices: [],
              lines: [{ role: 'a', text: 'PRIVATE_SPEECH', feeling: 'happy' }],
            },
          ],
        }
        return api('core/stage', {
          id: crypto.randomUUID(),
          rev: 0,
          version: 0,
          title,
          script,
          cast: [
            {
              role: 'a',
              cid: a.id,
              name: a.name,
              created: a.createdAt,
              actorKey: a.actorKey,
              look: outfit,
            },
          ],
        })
      }
      const scope = YWRoleIdentity.get(cid),
        request = { cid, look, roleStamp: scope }
      const call = async (body) => {
        const r = await fetch('/api/core/stage/looks/usage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        return { status: r.status, content: await r.json(), cache: r.headers.get('Cache-Control') }
      }
      const check = async () => (await call(request)).content
      const results = {}
      const blank = await call(request)
      results.empty =
        blank.status === 200 &&
        blank.content.available &&
        blank.content.total === 0 &&
        /no-store/.test(blank.cache)
      const docs = []
      for (let i = 0; i < 5; i++) docs.push(await create('港口' + i))
      await create('PRIVATE_PEER', peer)
      await create('PRIVATE_OTHER', cid, other)
      const folder = await api('core/files', {
        op: 'create',
        id: crypto.randomUUID(),
        title: 'PRIVATE_DIR',
        kind: 'folder',
      })
      const hidden = await create('PRIVATE_IN_FOLDER')
      await api('core/files', { op: 'move', id: hidden.id, rev: hidden.rev, parent: folder.id })
      const trashed = await api('core/files', { op: 'trash', id: folder.id, rev: folder.rev })
      const first = await check()
      results.limited = first.total === 5 && first.titles.join('|') === '港口0|港口1|港口2'
      results.opaque =
        !JSON.stringify(first).includes('PRIVATE') &&
        !JSON.stringify(first).includes(docs[0].id) &&
        Object.keys(first).sort().join(',') === 'available,revision,titles,total'
      const repeat = await check()
      results.stable = repeat.revision === first.revision
      await api('core/files', { op: 'rename', id: docs[4].id, rev: docs[4].rev, title: '港口9' })
      results.changed = (await check()).revision !== first.revision
      await api('core/files', { op: 'restore', id: folder.id, rev: trashed.rev })
      results.restored = (await check()).total === 6
      const invalid = await call({ ...request, look: 'x' })
      results.id = invalid.status === 400
      results.scope = (await call({ ...request, roleStamp: YWRoleIdentity.get(peer) })).status === 409
      results.unbound = (await call({ cid, look })).status === 409
      await api('characters/' + cid + '/rel', { restrict: { group: false } })
      const hiddenActor = await check()
      results.restricted = hiddenActor.available === false && Object.keys(hiddenActor).length === 1
      await api('characters/' + cid + '/rel', { restrict: { group: true } })
      results.allowed = (await check()).total === 6
      await api('characters/' + cid, {}, 'DELETE')
      add(cid)
      results.reused = (await call(request)).status === 409
      request.roleStamp = YWRoleIdentity.get(cid)
      results.newRole = (await check()).total === 0
      results.noCalls = sim.calls === 0
      return results
    })
    console.log('wardrobe + stage references', Object.keys(info).length, JSON.stringify(info))
    assert.deepEqual(
      Object.keys(info).filter((k) => !info[k]),
      [],
    )
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
)

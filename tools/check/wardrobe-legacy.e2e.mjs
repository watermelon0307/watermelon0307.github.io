// Compatibility with real v1 IDB keys. Textures and camera data are not
// read. The only imported file is a locally generated, low-poly robot.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { robot, portrait } from './stage-model.mjs'

await withAngel(
  async (page) => {
    const icon = await portrait(page)
    await page.evaluate(() => {
      sim.now = Date.now() - 86400000
      for (const id of ['isle', 'isle-2']) angelAdd(id, { proactiveOff: true })
      WarmthOS.nav('Avatar.html', {})
    })
    const frame = page.frameLocator('iframe[src*="Avatar.html"]').last()
    await frame.locator('[data-t="pick"][data-id=isle]').click()
    const view = page.frames().find((f) => f.url().includes('Avatar.html'))
    const result = await view.evaluate(
      async ({ png, bytes }) => {
        const id = 'isle',
          peer = 'isle-2',
          A = YWAvatars,
          raw = 'warmth.avatar.bind',
          checks = {}
        const file = (base64, name) =>
          new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name)
        const photo = await file(png, 'blue.png').arrayBuffer()
        const meta = await A.importVRM(file(bytes, 'original.vrm'))
        const bind = (at) => ({ model: meta.id, kind: 'vrm', framing: 'face', scale: 1.4, bg: 'image', at })
        const born = top.sim.now
        localStorage.setItem(raw, JSON.stringify({ [id]: bind(born + 1), [peer]: bind(born - 1000) }))
        const db = await new Promise((ok, no) => {
          const open = indexedDB.open('warmth-avatars', 1)
          open.onsuccess = () => ok(open.result)
          open.onerror = () => no(open.error)
        })
        const entry = (n, at) => ({ id: String(n).repeat(32), name: '先前造型 ' + n, at, kind: 'portrait' })
        const same = entry(1, born + 999),
          expired = entry(2, born - 1000),
          orphan = entry(3, born + 1000)
        const legacy = ['looks.v1', id],
          other = ['looks.v1', peer]
        await new Promise((ok, no) => {
          const tx = db.transaction('data', 'readwrite'),
            d = tx.objectStore('data')
          d.put({ id: legacy, items: [same, expired], rev: 5 })
          d.put({ id: other, items: [expired], rev: 4 })
          for (const look of [same, expired, orphan]) d.put({ id: [...legacy, look.id], portrait: photo })
          d.put({ id: [...other, expired.id], portrait: photo })
          for (const cid of [id, peer]) d.put({ id: 'bg:' + cid, type: 'image/png', buf: photo })
          tx.oncomplete = ok
          tx.onabort = () => no(tx.error)
        })
        db.close()
        const refused = async (fn) => {
          try {
            await fn()
            return false
          } catch (e) {
            return e.code === 'lookMissing' || e.code === 'lookChanged'
          }
        }
        const prior = await A.looks(id)
        checks.visible = prior.rev === 5 && prior.items.length === 1 && prior.items[0].id === same.id
        checks.prior = (await A.look(id, same.id)).portrait.size === photo.byteLength
        checks.blocked =
          (await refused(() => A.look(id, expired.id))) && (await refused(() => A.look(id, orphan.id)))
        checks.owner =
          A.binding(id)?.scale === 1.4 && top.YWCallAvatar.claims(id) && !!(await A.bgImage(id))
        checks.other =
          !A.binding(peer) &&
          !top.YWCallAvatar.claims(peer) &&
          !(await A.bgImage(peer)) &&
          !(await A.looks(peer)).items.length
        A.update(id, { scale: 1.1 })
        checks.kept = A.binding(id).scale === 1.1 && (await A.bgImage(id))?.size === photo.byteLength
        const slots = await Promise.allSettled(
          ['光', '影'].map((name) => A.changeLook(id, 5, 'portrait', { name, portrait: photo })),
        )
        const fresh = await A.looks(id)
        checks.conflict =
          slots.filter((x) => x.status === 'fulfilled').length === 1 &&
          slots.filter((x) => x.reason?.code === 'lookChanged').length === 1 &&
          fresh.rev === 6
        checks.coexist =
          (await A.look(id, same.id)).portrait?.size === photo.byteLength &&
          fresh.items.length === 2 &&
          !!(await A.look(id, fresh.items[0].id))
        const renamed = await A.changeLook(id, 6, 'rename', { id: same.id, name: '星帆' })
        checks.retainKey =
          renamed.items.some((x) => x.id === same.id && x.name === '星帆') &&
          !!(await A.data([...legacy, same.id]))
        const c = document.createElement('canvas')
        c.width = 1
        c.height = 2
        const image = await new Promise((ok) => c.toBlob(ok, 'image/png'))
        const tiny = await image.arrayBuffer()
        const migrated = await A.changeLook(id, 7, 'update', { id: same.id, portrait: tiny })
        const size = async (previous) => (await A.look(id, same.id, { previous })).portrait.size
        checks.migrated =
          migrated.items.some((x) => x.id === same.id && x.previousAt === same.at && !x.legacy) &&
          !(await A.data([...legacy, same.id])) &&
          (await size(true)) === photo.byteLength &&
          (await size(false)) === tiny.byteLength
        await A.changeLook(id, 8, 'restore', { id: same.id })
        checks.swap = (await size(false)) === photo.byteLength && (await size(true)) === tiny.byteLength
        const kept = await A.changeLook(id, 9, 'remove', { id: same.id })
        checks.removed =
          kept.rev === 10 &&
          (await refused(() => A.look(id, same.id, { previous: true }))) &&
          kept.items.length === 1 &&
          (await refused(() => A.look(id, same.id))) &&
          !(await A.data([...legacy, same.id]))
        checks.preserved =
          !!(await A.data([...legacy, expired.id])) && !!(await A.data([...other, expired.id]))
        A.bind(peer, meta)
        checks.noLegacyBg = !(await A.bgImage(peer)) && A.binding(peer).bg !== 'image'
        await A.clearBgImage(id)
        checks.cleared = !(await A.bgImage(id))
        const snapshot = localStorage.getItem(raw)
        const oldUser = localStorage.getItem('yowen_session')
        try {
          localStorage.setItem('yowen_session', JSON.stringify({ id: 'u_second', login: 'other' }))
          checks.signout =
            !A.binding(id) &&
            !top.YWCallAvatar.claims(id) &&
            (await refused(() => A.look(id, kept.items[0].id)))
        } finally {
          localStorage.setItem('yowen_session', oldUser)
        }
        checks.unchanged = localStorage.getItem(raw) === snapshot
        return checks
      },
      { png: icon.buffer.toString('base64'), bytes: robot().toString('base64') },
    )
    const missing = Object.entries(result)
      .filter(([, ok]) => ok !== true)
      .map(([k]) => k)
    console.log('wardrobe migration', Object.keys(result).length, JSON.stringify(missing))
    assert.deepEqual(missing, [])
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
)

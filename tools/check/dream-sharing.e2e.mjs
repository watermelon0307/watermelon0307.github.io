// Real, disposable local storage and sqlite. No account or model traffic.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'

const mode = process.env.DREAM_GRANTS || 'db'
await withAngel(
  async (p) => {
    const result = await p.evaluate(async (mode) => {
      const D = YWDream,
        { db } = YWVecMemApp,
        hour = 3600000
      sim.now = Date.now() - hour * 24 * 60
      const cid = 'dream_test',
        peer = 'dream_test2'
      for (const id of [cid, peer]) angelAdd(id, { proactiveOff: true })
      db.run("UPDATE characters SET name='海風' WHERE id IN (?,?)", cid, peer)
      const check = (ok, label) => {
        if (!ok) throw Error(label)
        count++
      }
      let count = 0
      const backend = () => (mode === 'db' ? D.where() === 'db' : D.where() === 'ls')
      D.load()
      if (mode === 'legacy') check(D.rollback().ok, 'switch to legacy')
      check(backend(), 'storage mode')
      const base = '/api/dream/sharing'
      const post = async (path, body, expected = 200) => {
        const r = await fetch(
          base + path,
          body
            ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              }
            : {},
        )
        const json = await r.json()
        check(
          r.status === expected,
          'status ' +
            r.status +
            ' instead of ' +
            expected +
            ' ' +
            path +
            ' ' +
            JSON.stringify(json).slice(0, 100),
        )
        check(
          !/PRIVATE_|dream_test|u_other|u_angel|"profile"\s*:|turns|roleStamp|lineAt|wakeAt|\bdg_/.test(
            JSON.stringify(json),
          ),
          'private values in response',
        )
        return json
      }
      const read = async () => (await post('')).groups
      const detail = async (group) => post('/review', { group })
      const drop = (data, target = 'all', status = 200) =>
        post('/revoke', { group: data.group, revision: data.revision, target, confirm: true }, status)
      const role = (id) => ({ id, createdAt: sim.now })
      const raw = (id) => D.load().dreams.find((d) => d.id === id)
      const grant = (id) => check(D.setKeep(raw(id), true).ok, 'grant ' + id)
      check(!(await read()).length, 'empty')
      const add = (id, owner = cid) => {
        const at = Date.now() - hour * 2
        const d = {
          id,
          cid: owner,
          cname: '海風',
          at,
          upd: at,
          world: { name: '森林 ' + id, tpl: 'custom', me: 'PRIVATE_ME', ta: 'PRIVATE_TA' },
          msgs: [{ id: 'sentence', r: 'a', t: 'PRIVATE_RAW', at }],
          woke: { title: 'PRIVATE_TITLE', text: 'PRIVATE_CONTENT', ta: 'PRIVATE_' + id, at, keep: false },
        }
        const data = D.load()
        data.dreams.push(d)
        check(D.attach(d, role(owner)) && D.save(data).ok, 'new')
        grant(id)
      }
      add('old')
      add('middle')
      add('recent')
      add('neighbor', peer)
      const before = JSON.stringify(D.exportData().dreams)
      const groups = await read()
      check(
        groups.length === 2 && !JSON.stringify(groups).includes('森林'),
        'separate namesakes, no story metadata on overview',
      )
      const one = groups.find((g) => g.count === 3),
        two = groups.find((g) => g.count === 1)
      check(one.group !== two.group && one.active === 2 && two.active === 1, 'independent counts')
      const card = await detail(one.group)
      check(
        card.items.map((x) => x.status).join() === 'active,active,waiting',
        'two in prompt and one waiting',
      )
      check(
        card.items.every((x) => x.expiresAt - x.sharedAt === 14 * 24 * hour),
        'expiry defined',
      )
      check(
        before === JSON.stringify(D.exportData().dreams) && D.load().mem[cid].every((m) => !m.turns),
        'review does not advance',
      )
      const firstNote = D.note(role(cid))
      check(
        firstNote.includes('PRIVATE_recent') &&
          firstNote.includes('PRIVATE_middle') &&
          !firstNote.includes('PRIVATE_old'),
        'consistent with actual prompt',
      )
      const current = await detail(one.group)
      await post('/revoke', { group: one.group, target: 'all', revision: current.revision }, 422)
      await drop(current, 'bad', 400)
      await drop(current, (await detail(two.group)).items[0].token, 409)
      await drop(card, 'all', 409)
      check(D.load().mem[cid].length === 3, 'no side effects after stale requests')
      const stale = current.items[0].token
      grant('recent')
      await drop(current, stale, 409)
      const renewed = await detail(one.group)
      check(renewed.items[0].token !== stale, 'new consent needs new review')
      if (mode === 'db') {
        db.run(
          "CREATE TRIGGER dream_share_failure BEFORE INSERT ON settings WHEN NEW.key='dl:meta' BEGIN SELECT RAISE(ABORT,'fault'); END",
        )
        await drop(renewed, 'all', 503)
        db.run('DROP TRIGGER dream_share_failure')
        check(
          D.remembered(cid, 'recent') && raw('recent').woke.keep && raw('middle').woke.keep,
          'all rows rolled back',
        )
      }
      const residue = mode === 'db' ? YWDreamDB.storage.getItem('warmth.dream.v1') : null
      const receipt = await drop(renewed, renewed.items[0].token)
      check(
        receipt.removed === 1 && receipt.remaining === 2 && raw('recent').woke.keep === false,
        'single grant',
      )
      check(
        D.note(role(cid)).includes('PRIVATE_old') && !D.note(role(cid)).includes('PRIVATE_recent'),
        'next eligible grant resumes',
      )
      if (mode === 'db') {
        // Pre-migration residue is not an alternative permission store.
        const archiveKey = 'warmth.dream.v1'
        const saved = localStorage.getItem(archiveKey)
        const shadow = JSON.parse(YWDreamDB.storage.getItem(archiveKey))
        const copy = shadow.dreams.find((x) => x.id === 'recent')
        const grantDoc = JSON.parse(residue)
        const old = grantDoc.dreams.find((x) => x.id === 'recent')
        check(!copy.woke.keep && old.woke.keep, 'independent old grant')
        const all = db.all
        localStorage.setItem(archiveKey, residue)
        await Promise.resolve()
        try {
          db.all = function (query, ...args) {
            if (/\bsqlite_master\b/i.test(query)) throw Error('catalog delayed')
            return all.call(this, query, ...args)
          }
          const request = await fetch(base)
          const inPrompt = D.prompt(role(cid))?.text?.includes('PRIVATE_recent') === true
          const visible = D.load().dreams.some((d) => d.id === 'recent' && d.woke?.keep)
          check(
            request.status === 503 && !inPrompt && !visible,
            'authorization lookup failed ' + [request.status, inPrompt, visible],
          )
        } finally {
          db.all = all
          if (saved == null) localStorage.removeItem(archiveKey)
          else localStorage.setItem(archiveKey, saved)
          await Promise.resolve()
        }
        check(
          !D.remembered(cid, 'recent') && raw('middle').woke.keep,
          'recovered from transient read failure',
        )
      }
      check(D.archive('middle').moved === 1, 'archive')
      const archived = await detail(one.group)
      check(archived.items[0].status === 'archived' && archived.active === 1, 'inactive archive')
      await drop(archived, archived.items[0].token)
      check(D.restore('middle').ok && !D.remembered(cid, 'middle'), 'never restored a revoked grant')
      const resumed = D.load(),
        item = resumed.dreams.find((d) => d.id === 'old')
      item.wakes = [{ ...item.woke, n: 1 }]
      delete item.woke
      check(D.save(resumed).ok && D.remembered(cid, 'old'), 'continued story has previous permission')
      const previous = await detail(one.group)
      check(previous.items[0].resumed, 'continued story marked')
      const pref = (on) => {
        const original = JSON.parse(db.get('SELECT data FROM characters WHERE id=?', cid).data)
        db.run(
          'UPDATE characters SET data=? WHERE id=?',
          JSON.stringify({ ...original, memoryPrefs: { longTerm: on } }),
          cid,
        )
      }
      pref(false)
      const pause = await detail(one.group)
      check(
        !D.note(role(cid)) && pause.items[0].status === 'paused' && !pause.active,
        'long-term memory off',
      )
      await drop(previous, 'all', 409)
      pref(true)
      check(D.note(role(cid)).includes('PRIVATE_old'), 'permission restored')
      const expired = D.load()
      expired.mem[cid][0].at = Date.now() - 14 * 24 * hour
      check(D.save(expired).ok && !D.note(role(cid)), 'expiration')
      const old = await detail(one.group)
      check(old.items[0].status === 'expired', 'expiry shown')
      await drop(old)
      check(
        !D.load().mem[cid] && raw('old').wakes.length === 1 && raw('old').msgs.length === 1,
        'removes only permission',
      )
      add('last')
      const last = await detail(one.group)
      const key = 'yowen_session',
        original = localStorage.getItem(key)
      localStorage.setItem(key, JSON.stringify({ id: 'u_other', login: 'local' }))
      try {
        await drop(last, 'all', 409)
      } finally {
        localStorage.setItem(key, original)
      }
      check(D.remembered(cid, 'last'), 'profile guard')
      await api('characters/' + cid, {}, 'DELETE')
      angelAdd(cid, { proactiveOff: true })
      db.run("UPDATE characters SET name='另一天' WHERE id=?", cid)
      add('new')
      const fresh = await detail(one.group)
      check(
        fresh.name === '另一天' && fresh.count === 1 && fresh.items[0].name === '森林 new',
        'separate replacement role',
      )
      const detached = (await read()).find((g) => !g.verified)
      const closed = await detail(detached.group)
      check(
        closed.count === 1 &&
          !JSON.stringify(closed).includes('森林') &&
          closed.items[0].status === 'unmatched',
        'no detached metadata',
      )
      await drop(last, 'all', 409)
      await drop(closed)
      check(
        D.note(role(cid)).includes('PRIVATE_new') && D.note(role(peer)).includes('PRIVATE_neighbor'),
        'separate replacement and namesake intact',
      )
      add('newer')
      check((await drop(await detail(one.group))).removed === 2, 'group removal')
      check(
        (await read()).length === 1 &&
          !D.note(role(cid)) &&
          D.note(role(peer)).includes('PRIVATE_neighbor'),
        'one group left',
      )
      check(
        backend() && D.exportData().dreams.length === 7,
        'all originals remain without storage migration',
      )
      return { mode, count, calls: sim.calls }
    }, mode)
    assert.equal(result.calls, 0)
    console.log(result)
  },
  { width: 390, height: 844 },
)

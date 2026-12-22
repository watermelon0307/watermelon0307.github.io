// Local, disposable records only. No remote identity, messages or providers.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
await withAngel(async (p) => {
  const report = await p.evaluate(async () => {
    const { db } = YWVecMemApp
    const actor = 'sister',
      twin = 'sister:second',
      suffix = 'first:sister'
    const ymd = '2027-01-10',
      day = (id) => 'life:once:v1:' + JSON.stringify(id) + ':' + ymd
    const keys = (id) => [
      'life:week:v1:' + id,
      day(id),
      'life:hidden:' + id,
      'life:outings:v1:' + id,
      'privacy:' + id + ':phone',
      'privacy_mem:' + id + ':diary',
      'mind:bond:' + id,
      'mind:ep:' + id,
      'mind:stale:' + id,
      'mind:sources:' + id,
      'mem:cool:' + id,
      'diary_must:' + id + ':' + ymd,
      'call-private:' + id + ':call_one',
      'lore_state:room_1:' + id,
      'taphone:retry:' + id,
      'diarylock:' + id,
      'inner:chat-interest:' + id,
      'phone_clue:' + id,
      'letters:log:' + id,
      'pstate:' + id,
    ]
    const locals = (id) =>
      [
        'warmth.aff.',
        'warmth.bond.',
        'warmth.bond.inv.',
        'warmth.bond.chk.',
        'warmth.mem.eyes.',
        'warmth.mem.meta.',
        'warmth.chat.look.character.',
        'warmth.state.ev.',
        'warmth.together.',
      ]
        .map((prefix) => prefix + id)
        .concat('warmth.local.wake.v1.' + encodeURIComponent(id))
    const drop = keys(actor).concat('extract:direct_sister', 'chat:manual:direct_sister')
    const keep = [
      ...keys(twin),
      ...keys(suffix),
      'chat:manual:sister_shared',
      'custom:sister:shared',
      'an:cfg',
      'yw:initMode',
    ]
    const localKeep = [
      ...locals(twin),
      ...locals(suffix),
      'warmth.local.link.role.sister.someRoom',
      'warmth.other.sister',
      'warmth.schedule.last',
      'warmth.ost',
      'yowen_session',
    ]
    const localDrop = locals(actor).concat('warmth.chat.wallimg.csister')
    const remove = async (id) => {
      const r = await fetch('/api/characters/' + encodeURIComponent(id), { method: 'DELETE' })
      return r.status
    }
    db.tx(() => {
      for (const id of [actor, twin, suffix, 'a']) angelAdd(id, { proactiveOff: true })
      for (const key of [...drop, ...keep])
        if (!['an:cfg', 'yw:initMode'].includes(key)) db.setSetting(key, { fixed: key })
      db.run(
        "INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,'direct','',?,'{}',?)",
        'direct_sister',
        JSON.stringify([actor]),
        sim.now,
      )
    })
    for (const k of [...localKeep, ...localDrop])
      if (localStorage.getItem(k) === null) localStorage.setItem(k, JSON.stringify({ value: k }))
    const fingerprint = () =>
      JSON.stringify({
        roles: db.all('SELECT id,name FROM characters ORDER BY id'),
        agenda: db.all("SELECT data FROM daily WHERE kind='schedule' ORDER BY ref"),
        conversations: db.all("SELECT id FROM conversations WHERE id='direct_sister'"),
        vals: [...drop, ...keep].map((k) => db.getSetting(k, null)),
        prefs: [...localKeep, ...localDrop].map((k) => localStorage.getItem(k)),
      })
    const originals = keep.map((k) => JSON.stringify(db.getSetting(k, null)))
    const prefs = localKeep.map((k) => localStorage.getItem(k))
    const initial = fingerprint()
    // A stale tab must not remove the previous account's character.
    const firstAccount = localStorage.getItem('yowen_session')
    localStorage.setItem('yowen_session', JSON.stringify({ id: 'other_profile', login: 'local' }))
    let wrongAccount
    try {
      wrongAccount = await remove(actor)
    } finally {
      localStorage.setItem('yowen_session', firstAccount)
    }
    const staleSafe = initial === fingerprint()
    // Serializing the disposable database can reopen the connection between
    // awaits. Use a trigger on this fixture database so a flush cannot drop it.
    db.run(
      "CREATE TRIGGER schedule_cut BEFORE DELETE ON settings WHEN OLD.key='life:week:v1:sister' BEGIN SELECT RAISE(ABORT,'disposable storage failure'); END",
    )
    let failure
    try {
      failure = await remove(actor)
    } finally {
      db.run('DROP TRIGGER schedule_cut')
    }
    const intact = fingerprint() === initial
    const gone = await remove(actor)
    const changed = () => ({
      missed: drop.filter((k) => db.get('SELECT key FROM settings WHERE key=?', k)),
      other: keep.filter((k, i) => JSON.stringify(db.getSetting(k, null)) !== originals[i]),
      local: localDrop.filter((k) => localStorage.getItem(k) !== null),
      unrelated: localKeep.filter((k, i) => localStorage.getItem(k) !== prefs[i]),
    })
    const after = changed()
    const duplicate = await remove(actor)
    const missing = await remove('life')
    const short = await remove('a')
    const roster = db
      .all('SELECT id FROM characters WHERE id IN (?,?,?,?) ORDER BY id', actor, twin, suffix, 'a')
      .map((x) => x.id)
    // The old timeline uses the first visible non-NPC for each
    // short slot. Removing a shadowed id must not erase that role's
    // entries, even when both full ids end with the same 12 chars.
    const suffix12 = 'abcdefghijkl'
    const first = 'visible-' + suffix12,
      other = 'shadow-' + suffix12
    const shared = 'c' + suffix12
    const wall = 'warmth.chat.wallimg.' + shared
    const bond = 'warmth.bond.chk.friend',
      invite = 'warmth.bond.inv.friend'
    db.tx(() => {
      for (const id of [other, first, 'friend', 'chk.friend', 'inv.friend'])
        angelAdd(id, { proactiveOff: true })
      db.run('UPDATE characters SET pinned=1 WHERE id=?', first)
    })
    const originalTimeline = JSON.stringify({
      posts: [
        { id: 103, by: shared },
        { id: 104, by: 'me', comments: [{ by: shared }] },
      ],
      muted: { [shared]: true },
    })
    localStorage.setItem('warmth.moments', originalTimeline)
    localStorage.setItem(wall, 'existing')
    localStorage.setItem(bond, 'active')
    localStorage.setItem(invite, 'invited')
    const shadow = await remove(other)
    const keptShared =
      localStorage.getItem('warmth.moments') === originalTimeline && localStorage.getItem(wall) === 'existing'
    const visible = await remove(first)
    const cleaned = JSON.parse(localStorage.getItem('warmth.moments'))
    const cleanedSlot =
      cleaned.posts.length === 1 &&
      cleaned.posts[0].by === 'me' &&
      !cleaned.posts[0].comments.length &&
      !cleaned.muted[shared] &&
      !localStorage.getItem(wall)
    const dropped = await remove('friend')
    const keptBond = localStorage.getItem(bond) === 'active' && localStorage.getItem(invite) === 'invited'
    const noOwners = [await remove('chk.friend'), await remove('inv.friend')]
    const clearedBond = localStorage.getItem(bond) === null && localStorage.getItem(invite) === null
    return {
      wrongAccount,
      staleSafe,
      shadow,
      keptShared,
      visible,
      cleanedSlot,
      dropped,
      keptBond,
      noOwners,
      clearedBond,
      failure,
      intact,
      gone,
      after,
      duplicate,
      missing,
      short,
      roster,
      last: changed(),
      calls: sim.calls,
    }
  })
  assert(report.wrongAccount >= 400, 'a changed account must no longer be writable')
  assert.equal(report.staleSafe, true, 'a stale account preserved all data')
  assert.deepEqual(
    [report.shadow, report.visible, report.dropped, ...report.noOwners],
    [200, 200, 200, 200, 200],
  )
  assert.equal(report.keptShared, true, 'a hidden id must preserve the active local timeline and wallpaper')
  assert.equal(report.cleanedSlot, true, 'deleting the only remaining id also clears the slot')
  assert.equal(report.keptBond, true, 'shared keys survive until the corresponding roles are gone')
  assert.equal(report.clearedBond, true)
  assert(report.failure >= 400, 'expected a failed write')
  assert.equal(report.intact, true, 'SQLite rollback also prevents local preference removal')
  assert.equal(report.gone, 200)
  assert.deepEqual(report.after, { missed: [], other: [], local: [], unrelated: [] })
  assert.deepEqual(report.roster, ['first:sister', 'sister:second'])
  assert.deepEqual(report.last, report.after)
  assert.deepEqual([report.duplicate, report.missing, report.short, report.calls], [200, 200, 200, 0])
  console.log(
    '✓ Prefix, suffix, short and missing roles preserve other private settings, shared preferences, dates and login. A failed SQLite transaction removes nothing.',
  )
})

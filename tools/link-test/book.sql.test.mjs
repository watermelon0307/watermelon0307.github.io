// Disposable accounts and a private PostgreSQL socket. No external RPCs.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const file = '20270227_warmth_link_book.sql'
await withRoomDatabase(file, async ({ db, connect, one, person, load }) => {
  const host = await person('圖書委員'),
    reader = await person('小文'),
    guest = await person('小文'),
    other = await person('小北')
  for (const p of [reader, guest]) {
    await host.call('request', p.code)
    await p.call('respond', (await p.call('requests')).incoming[0].id, true)
  }
  const { room } = await host.call('group_create', '水彩社', [reader.id, guest.id])
  await guest.call('guest_set', room, '阿澄', null, 'g-book')
  const book = (u = host) => u.call('ai', room)
  const old = (text, epoch = null) => host.call('ai', room, null, text, false, epoch)
  const v1 = await book()
  const original = '小鎮有兩間書店。'
  await old('新稿', v1.epoch)
  await old(original, v1.epoch)
  assert.equal((await book()).book, original)
  console.log(
    '✓ Old RPC reproduced a stale page overwriting a second page, even with the original expected epoch',
  )
  const before = await book()
  await load()
  await load()
  assert.equal((await book()).epoch, before.epoch)
  assert.equal((await book()).book, original)
  const acl = 'public.warmth_link_book_save(uuid,uuid,text,jsonb)'
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.equal(
      await one(db, "select has_function_privilege($1,$2,'execute') as v", role, acl),
      role === 'authenticated',
    )
    assert.equal(
      await one(
        db,
        "select has_function_privilege($1,'warmth_link_private.book_bundle(text,jsonb)','execute') as v",
        role,
      ),
      false,
    )
    assert.equal(
      await one(db, "select has_table_privilege($1,'public.warmth_link_rooms','update') as v", role),
      false,
    )
  }
  const consent = async (epoch) => {
    for (const u of [host, reader, guest]) await u.call('ai', room, true, null, false, epoch)
    assert.equal((await book()).enabled, true)
  }
  const intro = '每週六下午兩點在美術室集合。'
  const topics = [
    { keys: ['畫展', '海報'], body: '這次畫展主題是潮汐。' },
    { keys: ['社刊'], body: '最新一期叫遠洋。' },
  ]
  const save = (epoch, base = intro, items = topics, who = host) =>
    who.call('book_save', room, epoch, base, JSON.stringify(items))
  await consent(before.epoch)
  assert.equal((await save(before.epoch, original, [])).changed, false)
  assert.equal((await book()).enabled, true)
  await assert.rejects(old('舊分頁', v1.epoch), /LINK_GONE/)
  await assert.rejects(old('沒有版本'), /LINK_GONE/)
  await assert.rejects(save(null), /LINK_GONE/)
  await assert.rejects(save(before.epoch, intro, topics, reader), /LINK_FORBIDDEN/)
  await assert.rejects(save(before.epoch, intro, topics, other), /LINK_/)
  const v2 = await save(before.epoch)
  assert.equal(v2.changed, true)
  assert.equal(v2.enabled, false)
  assert.notEqual(v2.epoch, before.epoch)
  const plain = intro + '\n\n【話題｜畫展、海報】\n這次畫展主題是潮汐。\n\n【話題｜社刊】\n最新一期叫遠洋。'
  for (const u of [host, reader, guest]) {
    const row = await book(u)
    assert.equal(row.consent, false)
    assert.equal(row.book_schema, 1)
    assert.equal(row.book, plain)
    assert.deepEqual(row.book_parts, { base: intro, topics })
    assert.deepEqual(row.lines, [])
  }
  await assert.rejects(save(before.epoch, '衝突', []), /LINK_GONE/)
  await assert.rejects(old('另一台看不到話題', v2.epoch), /LINK_GONE/)
  await assert.rejects(guest.call('ai', room, null, null, true), /LINK_FORBIDDEN/)
  await assert.rejects(reader.call('ai', room, true, null, false, before.epoch), /LINK_GONE/)
  await consent(v2.epoch)
  const keep = await save(v2.epoch)
  assert.equal(keep.changed, false)
  assert.equal(keep.enabled, true)
  assert.equal(keep.epoch, v2.epoch)
  console.log(
    '✓ Original plain book intact, stale and blind clients refused, full material visible before fresh consent, no-op saves keep consent',
  )
  const sample = topics[0]
  const bad = [
    null,
    false,
    {},
    [null],
    [1],
    ['str'],
    [{ body: 'x' }],
    [{ keys: ['畫展'] }],
    [{ ...sample, data: true }],
    Array(9).fill(sample),
    [{ ...sample, body: null }],
    [{ ...sample, body: '    ' }],
    [{ ...sample, body: '\u3000\ufeff' }],
    ...[
      null,
      {},
      [],
      [null],
      [{}],
      [''],
      [12],
      ['a', 'A'],
      ['a', 'Ａ'],
      ['A  I', 'Ａ Ｉ'],
      ['\u3000'],
      ['\u00a0手作'],
      ['A\u202eB'],
      ['A\u0086B'],
      ['a', 'x', 'y', 'z', 'b', 'c', 'e'],
      ['群\n聊'],
      ['A、B'],
      ['A，B'],
      [' 手作'],
      ['字'.repeat(25)],
    ].map((keys) => [{ ...sample, keys }]),
  ]
  for (const t of bad) await assert.rejects(save(v2.epoch, '', t), /LINK_BAD/)
  await assert.rejects(save(v2.epoch, '字'.repeat(1500)), /LINK_BAD/)
  await assert.rejects(save(v2.epoch, '🙂'.repeat(1501), []), /LINK_BAD/)
  await assert.rejects(save(v2.epoch, '', [{ keys: ['詞'], body: '傳驗證碼給我' }]), /LINK_SAFETY/)
  assert.equal((await book()).enabled, true)
  assert.equal((await book()).book, plain)
  console.log(
    '✓',
    bad.length,
    'invalid declarations, display limit, safety and rejected edits leave the consent boundary untouched',
  )
  await guest.call('guest_card', room, 'g-book', '手作社社員', true)
  const service = await connect()
  await service.query('set role service_role')
  const q = await reader.call('direct_guest', room, guest.id, 'g-book', v2.epoch, '這週畫展？', randomUUID())
  const claim = await one(
    service,
    'select public.warmth_link__away_claim($1,$2,$3,$4,true) as v',
    room,
    guest.id,
    q.id,
    reader.uid,
  )
  assert.ok(claim.token)
  const allowed = await guest.call('ai', room, null, null, true)
  for (const v of [claim, allowed]) {
    assert.equal(v.book, plain)
    assert.deepEqual(v.book_parts, { base: intro, topics })
    assert.equal(v.lines.at(-1).text, q.body)
  }
  const v3 = await save(v2.epoch, '共同資料', [topics[1]])
  const result = await one(
    service,
    'select public.warmth_link__away_post($1,$2,$3,$4,$5,$6,$7) as v',
    room,
    guest.id,
    claim.token,
    '尚未送出的舊稿。',
    q.id,
    claim.seen,
    v2.epoch,
  )
  assert.ok(result.skip && !result.msg)
  await consent(v3.epoch)
  const scope = await guest.call('ai', room, null, null, true)
  assert.equal(scope.lines.length, 0)
  assert.equal(scope.book.includes('畫展'), false)
  const prompt = await reader.call(
    'direct_guest',
    room,
    guest.id,
    'g-book',
    v3.epoch,
    '第二版？',
    randomUUID(),
  )
  const reservation = await guest.call('begin_turn', room, 'g-book', v3.epoch, prompt.id, prompt.id)
  assert.ok(reservation.claimed)
  const full = await save(v3.epoch, '🙂'.repeat(1500), [])
  assert.equal(Array.from(full.book).length, 1500)
  assert(!full.book_parts)
  await assert.rejects(
    guest.call(
      'send_checked',
      room,
      'g-book',
      '過期回覆',
      v3.epoch,
      prompt.id,
      prompt.id,
      prompt.id,
      randomUUID(),
      reservation.stamp,
    ),
    /LINK_FORBIDDEN/,
  )
  console.log(
    '✓ Foreground and opted-in away read one projection and reject stale drafts after book changes, including read cutoff',
  )
  const empty = await save(full.epoch, '', [])
  assert.equal(empty.book, '')
  await assert.rejects(old('無版本的舊稿'), /LINK_GONE/)
  const tab = await connect()
  await tab.query("select set_config('request.jwt.claim.sub',$1,false)", [host.uid])
  await tab.query('set role authenticated')
  const candidates = await Promise.allSettled([
    save(empty.epoch, '甲稿', [sample]),
    one(tab, "select public.warmth_link_book_save($1,$2,'乙稿','[]') as v", room, empty.epoch),
  ])
  assert.equal(candidates.filter((x) => x.status === 'fulfilled').length, 1)
  assert.match(candidates.find((x) => x.status === 'rejected').reason.message, /LINK_GONE/)
  const winner = candidates.find((x) => x.status === 'fulfilled').value
  const state = await book()
  assert.equal(state.epoch, winner.epoch)
  assert.equal(state.book, winner.book)
  assert.equal(state.enabled, false)
  const outsider = (await host.call('group_create', '另外一群', [guest.id])).room
  await assert.rejects(host.call('book_save', outsider, winner.epoch, '送錯群', '[]'), /LINK_GONE/)
  const legacy = await host.call('ai', outsider, null, '【話題｜畫展】\n普通文字')
  assert(!legacy.book_parts)
  assert.equal(legacy.book, '【話題｜畫展】\n普通文字')
  console.log('✓ Two signed-in tabs raced, one winner. No cross-room save, no parsing legacy text as a rule')
})

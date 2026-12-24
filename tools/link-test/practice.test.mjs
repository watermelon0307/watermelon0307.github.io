import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { open } from '../../os/link-practice.mjs'
import { formatBook } from '../../os/link-book.mjs'
import { keptDetails } from '../../os/link-practice-panel.mjs'

test('Local checks protect exact original details only, without fabricating a match', () => {
  const full='手作社的阿澄，摺一艘藍紙船，在帆上畫一顆星。🌟'
  const short='藍紙船，帆上一顆星。🌟'
  const run = (s, next=short) => keptDetails(full, next, s)
  assert.deepEqual(run(''),{parts:[]})
  assert.deepEqual(run('  藍紙船\n一顆星 \n一顆星\n🌟'),{parts:['藍紙船','一顆星','🌟']})
  assert.match(run('一顆星','畫三顆星').error,/缺少「一顆星」/)
  assert.match(run('手作社\r\n阿澄').error,/缺少「手作社」、「阿澄」/)
  for(const key of ['<b>','另一段','三顆星','\u200b','\ud83c','一\n顆\n星\n畫\n帆','星'.repeat(241)])
    assert.ok(run(key).error)
})

const own = {
  me: true,
  id: 'OWNER_ID',
  key: 'member:OWNER_ID:SINCE_A',
  name: '小文',
  label: '小文',
  remark: 'PRIVATE_REMARK',
}
const peer = {
  me: false,
  id: 'PEER_ID',
  key: 'member:PEER_ID:SINCE_B',
  name: '小文',
  label: '小文（成員2）',
  avatar: 'PRIVATE_PHOTO',
}
const other = {
  me: false,
  bot: true,
  id: 'GUEST_TWO',
  owner: 'PEER_ID',
  key: 'guest:member:PEER_ID:SINCE_B:GUEST_TWO',
  name: '星',
  label: '星',
  by: '小文（成員2）',
}
const guest = { owner: own.id, key: 'GUEST_ONE', name: '小岑', mine: true }
const invite = { owner: peer.id, key: other.id, name: other.name }
function setup() {
  const h = {
    at: Date.UTC(2026, 5, 2),
    slot: { name: guest.name, profile: 'PRIVATE_OTHER_TIE' },
    who: { name: guest.name, persona: '做手工紙。', tone: '惜字如金', createdAt: 1 },
    r: { mode: 'own', key: 'a'.repeat(64), provider: 'Studio', model: 'warm' },
    info: {
      kind: 'group',
      id: 'ROOM_ID',
      me: own,
      members: [own, peer, other, { name: 'PRIVATE_REST' }],
      guests: [guest, invite],
    },
    scope: {
      scope: 'no lines',
      lines: [{ text: 'PRIVATE_HISTORY' }],
      consent: true,
      enabled: true,
      epoch: 'EPOCH',
      book: 'BOOK_TEXT',
      guests: [guest, invite],
    },
    sends: [],
    checks: 0,
    active: true,
    current: () => h.active,
    clock: () => h.at,
    uuid: randomUUID,
    hash: (s) => createHash('sha256').update(s).digest('hex'),
    seat: (d) => (d.guestKey === guest.key && d.characterId === 'local_c' ? h.slot : null),
    role: (k) => (k === 'local_c' ? h.who : null),
    peers: (r) => r.members,
    read: async (id, signal) => {
      assert.equal(signal?.aborted ?? false, false)
      h.checks++
      assert.equal(id, h.info.id)
      return { info: h.info, scope: h.scope }
    },
    policy: () => 'all ages',
    route: (s) => (s.characterId === 'local_c' ? h.r : null),
    phrase: ({ cast, style, role, book, line }) => ({
      input: { system: JSON.stringify({ cast, style, bio: role.persona, book }), prompt: line },
      nickname: '小文',
      clean: (s) => (s === 'no' ? null : s),
    }),
    generate: async (input) => {
      h.sends.push(input)
      return h.action ? h.action() : '試叫一次'
    },
  }
  const draft = {
    roomId: h.info.id,
    ownerId: own.id,
    epoch: h.scope.epoch,
    characterId: 'local_c',
    guestKey: guest.key,
    guestName: guest.name,
    ownerKey: own.key,
    ownerLabel: own.label,
    targetKey: peer.key,
    targetLabel: peer.label,
    message: '你平常叫我什麼？',
    style: '短句',
    mine: '叫我文姐',
    tie: '叫阿文',
    includeBook: false,
  }
  const gate = open(h)
  const review = (d = draft) => gate.request({ op: 'review', draft: d })
  const submit = (p, d = draft, signal) =>
    gate.request({ op: 'ask', ticket: p.ticket, proof: p.proof, draft: d, confirm: true }, signal)
  return { h, draft, gate, review, submit }
}

function asOwner(d) {
  return { ...d, targetKey: own.key, targetLabel: own.label, tie: '' }
}
test('A second private speaker gets a fresh approval, own input and no transcript', async () => {
  for (const reverse of [false, true]) {
    const { h, draft, review, submit } = setup()
    draft.brief = '試紙船'
    draft.includeBook = true
    h.action = () => '只留在本機的第一句'
    const a = reverse ? asOwner(draft) : draft
    const b = reverse ? draft : asOwner(draft)
    const first = await submit(await review(a), a)
    assert.deepEqual(Object.keys(first.comparison).sort(), ['id','until'])
    assert.equal(first.comparison.until, h.at + 180000)
    assert.doesNotMatch(JSON.stringify(first.comparison), /PRIVATE|新同學|書|紙船|小文|OWNER|PEER|第一句/)
    const against = first.comparison.id
    const other = { ...b, against }
    const view = await review(other)
    const replay = await review(other)
    assert.equal(h.sends.length, 1)
    assert.equal(view.who, reverse ? 'member' : 'me')
    assert.doesNotMatch(JSON.stringify(view), /第一句/)
    h.action = () => '另一句'
    const result = await submit(view, other)
    assert(result.compared === true && !result.comparison && result.line === '另一句')
    assert.equal(h.sends.length, 2)
    const call = JSON.stringify(h.sends.at(-1))
    assert.match(call, /試紙船/)
    assert(!call.includes(against))
    assert.doesNotMatch(call, /第一句|PRIVATE|OWNER_ID|PEER_ID|ROOM_ID/)
    if (!reverse) assert.doesNotMatch(call, /叫阿文/)
    await assert.rejects(submit(replay, other), /comparison_ended/)
    await assert.rejects(review(other), /comparison_ended/)
    assert.equal(h.sends.length, 2)
  }
})
test('A comparison is rejected if anything except the selected speaker changes', async () => {
  const cases = [
    (h, d) => { d.message += '！' },
    (h, d) => { d.style = '長句' },
    (h, d) => { d.brief = '不同的人設' },
    (h, d) => { d.mine = '不同的稱呼' },
    (h, d) => { d.includeBook = false },
    (h) => { h.scope.book = '新的世界' },
    (h) => { h.slot.profile += '-updated' },
    (h) => { h.who.persona += '更新' },
    (h) => { h.at += 180000 },
    (h) => { h.at-- },
    (h) => { h.r.key = 'b'.repeat(64) },
    (h) => { h.policy = () => 'changed' },
    (h) => { h.info.members.push({ key: 'later', id: 'friend', label: '後來的人' }) },
    (h, d) => { d.against = randomUUID() },
    (h, d) => Object.assign(d, { targetKey: peer.key, targetLabel: peer.label, tie: '同學' }),
  ]
  for (const change of cases) {
    const { h, draft, review, submit } = setup()
    draft.includeBook = true
    const { comparison } = await submit(await review())
    const next = { ...asOwner(draft), against: comparison.id }
    change(h, next)
    await assert.rejects(review(next), /comparison_ended/, String(change))
    assert.equal(h.sends.length, 1)
  }
})
test('A revoked, expired, forgotten or superseded comparison cannot produce a usable reply', async () => {
  for (const what of ['forget', 'consent', 'replace', 'expireDuring', 'forgetDuring']) {
    const { h, draft, review, submit, gate } = setup()
    const { comparison } = await submit(await review())
    const next = { ...asOwner(draft), against: comparison.id }
    const approved = await review(next)
    const forget = () => gate.request({ op: 'forget', id: comparison.id })
    if (what === 'forget') await forget()
    if (what === 'consent') h.scope.consent = false
    if (what === 'replace') await submit(await review())
    h.action = async () => {
      if (what === 'expireDuring') h.at += 180001
      if (what === 'forgetDuring') await forget()
      return 'expired'
    }
    await assert.rejects(submit(approved, next), /comparison_ended|consent_changed/)
    assert.equal(h.sends.length, what.endsWith('During') || what === 'replace' ? 2 : 1)
  }
})
test('Only humans can compare, no foreign handle, result injection or extra model content', async () => {
  const { h, draft, review, submit, gate } = setup()
  const botDraft = { ...draft, targetLabel: other.label, targetKey: other.key }
  assert.equal((await submit(await review(botDraft), botDraft)).comparison, undefined)
  const { comparison } = await submit(await review(asOwner(draft)), asOwner(draft))
  const b = { ...draft, against: comparison.id }
  await assert.rejects(review({ ...botDraft, against: comparison.id }), /comparison_ended/)
  await assert.rejects(setup().review(b), /comparison_ended/)
  for (const invalid of [{ ...b, previous: 'private' }, { ...b, against: '' }, { ...b, against: comparison }])
    await assert.rejects(async () => review(invalid), /bad_input/)
  await assert.rejects(async () => gate.request({ op: 'forget', id: comparison.id, answer: 'private' }), /bad_input/)
  const ticket = await review(b)
  await assert.rejects(submit(ticket, draft), /approval_ended/)
  assert.equal(h.sends.length, 2)
})

test('Two short bios, one speaker. A fresh approval sends only the second bio and no transcript', async () => {
  for(const mine of [false,true]){
    const {h,draft,review,submit}=setup()
    const a={...(mine?asOwner(draft):draft),brief:'喜歡摺紙船。',includeBook:true}
    h.action=()=> '第一版只在畫面'
    const {comparison}=await submit(await review(a),a)
    assert.deepEqual(Object.keys(comparison).sort(),['id','until'])
    const b={...a,against:comparison.id,variant:'brief',brief:'熱衷畫水彩。'}
    const preview=await review(b)
    assert.equal(preview.persona,b.brief)
    assert.equal(preview.target,a.targetLabel)
    assert.equal(preview.book,'BOOK_TEXT')
    assert.equal(h.sends.length,1)
    await assert.rejects(submit(preview,{...b,brief:'其他'}),/approval_ended/)
    h.action=()=> '第二版'
    const replay=await review(b)
    const result=await submit(await review(b),b)
    assert.equal(result.line,'第二版')
    assert.equal(result.compared,true)
    assert.equal(result.comparison,undefined)
    const call=JSON.stringify(h.sends[1])
    assert.match(call,/熱衷畫水彩/)
    assert.match(call,/BOOK_TEXT/)
    assert.doesNotMatch(call,/第一版|摺紙船|做手工紙|PRIVATE_|OWNER_ID|ROOM_ID|PEER_ID/)
    assert(!call.includes(comparison.id))
    await assert.rejects(submit(replay,b),/comparison_ended/)
    assert.equal(h.sends.length,2)
  }
})
test('A version comparison never doubles as a speaker switch or as full-profile disclosure',async()=>{
  const {h,draft,review,submit}=setup()
  const one={...draft,brief:'版本甲'}
  const first=await submit(await review(one),one)
  const b={...one,brief:'版本乙',against:first.comparison.id,variant:'brief'}
  const {variant,...without}=b
  for(const wrong of [without,asOwner(b),{...b,tie:'改名'}, {...b,style:'長句'}, {...b,message:'換題'},
    {...b,brief:' 版本甲 '}, {...b,includeBook:true}, {...b,targetKey:other.key,targetLabel:other.label}]){
    await assert.rejects(review(wrong),/comparison_ended/)
  }
  for(const bad of [{...b,variant:'speaker'},{...b,variant:false},{...b,brief:''},
    {...b,against:null}, {...b,previous:'舊答覆'}, {...one,variant:'brief'}]){
    await assert.rejects(async()=>review(bad),/bad_input/)
  }
  const withFull=await submit(await review())
  await assert.rejects(review({...b,against:withFull.comparison.id}),/comparison_ended/)
  assert.equal(h.sends.length,2)
})
test('Changing a roster, consent, source, or timer stops a second version, including during inference',async()=>{
  for(const kind of ['expired','clock','member','cancel','role','revoke','book','during']){
    const {h,draft,review,submit,gate}=setup()
    const one={...draft,brief:'第一版',includeBook:true}
    const {comparison}=await submit(await review(one),one)
    const next={...one,brief:'第二版',against:comparison.id,variant:'brief'}
    const ok=await review(next)
    if(kind==='expired')h.at+=180000
    if(kind==='clock')h.at--
    if(kind==='member')h.info.members.push({key:'new',label:'新成員'})
    if(kind==='cancel')await gate.request({op:'forget',id:comparison.id})
    if(kind==='role')h.who.persona='changed'
    if(kind==='revoke')h.scope.consent=false
    if(kind==='book')h.scope.book='changed'
    if(kind==='during')h.action=()=>{h.at+=180001;return '過期結果'}
    await assert.rejects(submit(ok,next),/comparison_ended|approval_ended|consent_changed|role_changed/)
    assert.equal(h.sends.length,kind==='during'?2:1,kind)
  }
})

test('A short bio replaces the original for this rehearsal only. The approval binds both.', async () => {
  const { h, draft, review, submit } = setup()
  const persona = h.who.persona
  const selected = { ...draft, brief: '  手作社的阿澄，最喜歡摺紙船。  ' }
  const visible = selected.brief.trim()
  const view = await review(selected)
  assert.equal(view.persona, visible)
  assert.equal(view.tone, h.who.tone)
  assert.equal(h.sends.length, 0)
  await assert.rejects(submit(view, draft), /approval_ended/)
  await assert.rejects(submit(await review(selected), { ...selected, brief: '換了身分' }), /approval_ended/)
  const next = await review(selected)
  h.who.persona = '已經換人'
  await assert.rejects(submit(next, selected), /role_changed/)
  h.who.persona = persona
  assert.equal(h.sends.length, 0)
  await submit(await review(selected), selected)
  assert.equal(h.sends.length, 1)
  const sent = JSON.parse(h.sends[0].system.split('\n')[0])
  assert.equal(sent.bio, visible)
  assert.equal(sent.style, draft.style)
  assert.equal(sent.cast.at(-1).tie, draft.tie)
  assert.doesNotMatch(JSON.stringify([view, h.sends]), /做手工紙|PRIVATE_/)
  assert.equal(h.who.persona, persona)
  assert.equal((await review()).persona, persona)
  for (const brief of ['', ' ', null, {}, '\u202e', '\ud800', '紙'.repeat(241)])
    await assert.rejects(async () => review({ ...draft, brief }), /bad_input/)
  assert.equal((await review({ ...draft, brief: '紙'.repeat(240) })).persona.length, 240)
})

test('A directed question reads one approved relationship and keeps the roster private', async () => {
  const { h, draft, review, submit } = setup()
  draft.message = '我們是什麼關係？'
  draft.tie = '新同學，叫「阿文」'
  h.phrase = ({ cast, uniqueInviter, directText, line }) => {
    assert.equal(uniqueInviter, false)
    assert.equal(directText, draft.message)
    assert.equal(cast.length, 2)
    assert.equal(cast[1].tie, draft.tie)
    return { input: { system: '新同學，阿文', prompt: line }, nickname: '阿文', mode: 'bond',
      relation: '新同學', clean: (s) => s }
  }
  const r = await review()
  assert.equal(r.focus, 'bond')
  assert.equal(r.relation, '新同學')
  assert.equal(r.mine, '')
  assert.equal(r.tie, '新同學')
  assert.equal(r.nickname, '阿文')
  assert.doesNotMatch(JSON.stringify(r), /文姐|PRIVATE|PEER_ID|OWNER_ID|GUEST_TWO/)
  assert.equal(h.sends.length, 0)
  await assert.rejects(submit(r, { ...draft, tie: '搭檔' }), /approval_ended/)
  assert.equal(h.sends.length, 0)
  const next = await review()
  await submit(next)
  assert.equal(h.sends.length, 1)
  assert.doesNotMatch(JSON.stringify(h.sends), /文姐|PRIVATE|PEER_ID|OWNER_ID|GUEST_TWO/)
  await assert.rejects(submit(next), /approval_ended/)
})

test('A third seat with a confusable public name blocks unique-inviter claims', async () => {
  const { h, draft, review } = setup()
  const renamed = { ...own, name: 'Ava', label: 'Ava' }
  draft.ownerLabel = renamed.label
  draft.message = '誰帶你來的？'
  h.info.members = [renamed, peer, { ...other, name: 'ＡＶＡ' }]
  let seen
  h.phrase = ({ uniqueInviter }) => {
    seen = uniqueInviter
    return { input: { system: '身分', prompt: '誰帶你來的？' }, mode: 'inviter' }
  }
  await assert.rejects(review(), /room_changed/)
  assert.equal(seen, false)
  h.info.members.pop()
  assert.equal((await review()).focus, 'inviter')
  assert.equal(seen, true)
  assert.equal(h.sends.length, 0)
})

test('Review and generation agree on selected topics. A changed consent cancels a pending rehearsal.', async () => {
  for (const mode of ['off', 'on', 'stale']) {
    const { h, review, submit, draft } = setup()
    const base = '每週六集合。',
      topics = [
        { keys: ['社刊', '雜誌'], body: '本期叫遠洋。' },
        { keys: ['海報'], body: '這次主題是潮汐。' },
      ]
    const book = formatBook(base, topics)
    Object.assign(h.scope, { book, book_parts: { base, topics } })
    Object.assign(draft, { message: '最新一期雜誌叫什麼？', includeBook: mode !== 'off' })
    const v = await review()
    if (mode === 'off') {
      assert.equal(v.book, '')
      assert.equal(v.matchedTopics, undefined)
    } else {
      assert.match(v.book, /每週六集合。/)
      assert.match(v.book, /本期叫遠洋。/)
      assert.equal(v.matchedTopics, 1)
      assert.equal(v.bookTotal, Array.from(book).length)
    }
    if (mode === 'stale') {
      h.scope.epoch = 'edited'
      await assert.rejects(submit(v), /consent_changed/)
      assert.equal(h.sends.length, 0)
      continue
    }
    await submit(v)
    assert.equal(h.sends.length, 1)
    assert.equal(JSON.stringify(h.sends).includes('遠洋'), mode === 'on')
    assert.doesNotMatch(JSON.stringify([v, h.sends]), /潮汐|海報/)
  }
})

test('The sample only uses two confirmed seats and the typed question. There is no real transcript, ID or other relationship.', async () => {
  const { h, review, submit } = setup()
  const x = await review()
  assert.equal(x.target, peer.label)
  assert.equal(x.who, 'member')
  assert.equal(x.mine, '叫我文姐')
  assert.equal(x.book, '')
  assert.equal(h.sends.length, 0)
  const result = await submit(x)
  assert.equal(result.line, '試叫一次')
  assert(Number.isInteger(result.modelMs) && result.modelMs >= 0)
  assert.equal(h.checks, 3)
  assert.equal(h.sends.length, 1)
  const txt = JSON.stringify([x, h.sends])
  assert.doesNotMatch(txt, /PRIVATE|ROOM_ID|SINCE|PEER_ID|OWNER_ID|GUEST_|BOOK_TEXT|local_c/)
  assert.match(txt, /叫阿文/)
  await assert.rejects(submit(x), /approval_ended/)
})
test('Inviter, host and invited AI keep separate names. The book is optional.', async () => {
  for (const [p, kind] of [
    [own, 'me'],
    [{ ...peer, host: true }, 'host'],
    [other, 'bot'],
  ]) {
    const { h, draft, review, submit } = setup()
    h.info.members = [own, p].filter((p, i) => !i || p !== own)
    Object.assign(draft, {
      targetKey: p.key,
      targetLabel: p.label,
      tie: p.me ? '' : '叫新同學',
      includeBook: true,
    })
    const x = await review()
    assert.equal(x.who, kind)
    assert.equal(x.book, 'BOOK_TEXT')
    assert.equal(x.tie, p.me ? draft.mine : draft.tie)
    await submit(x)
    assert.equal(JSON.parse(h.sends[0].system.split('\n')[0]).cast.length, p.me ? 1 : 2)
  }
})
test('A change in the room, member, consent, role, style, model or scenario invalidates the review', async () => {
  for (const change of [
    (h) => (h.active = false),
    (h) => (h.info.kind = 'direct'),
    (h) => (h.info.me = peer),
    (h) => (h.info.members = [own, { ...peer, key: 'rejoined' }]),
    (h) => (h.scope.consent = false),
    (h) => (h.scope.enabled = false),
    (h) => (h.scope.epoch = 'rejoined'),
    (h) => (h.scope.guests = []),
    (h) => (h.info.guests = [{ ...guest, name: 'another' }]),
    (h) => (h.info.members = [own, { ...peer, label: 'another' }]),
    (h) => h.who.createdAt++,
    (h) => (h.who.persona = 'new'),
    (h) => (h.slot.profile = 'other'),
    (h) => (h.r.key = 'b'.repeat(64)),
    (h) => (h.at += 120000),
    (h) => h.at--,
    (_, d) => (d.message += '!'),
    (_, d) => (d.includeBook = true),
    (_, d) => (d.tie = 'edit'),
    (_, d) => (d.mine = 'edit'),
    (_, d) => (d.style = 'edit'),
    (_, d) => (d.targetKey = other.key),
  ]) {
    const { h, draft, review, submit } = setup()
    const x = await review()
    change(h, draft)
    await assert.rejects(submit(x), /changed|approval_ended/, String(change))
    assert.equal(h.sends.length, 0)
  }
})
test('A changed book only matters when included. Do not expose late or filtered lines or retry implicitly.', async () => {
  for (const [result, change, code] of [
    ['later', (h) => (h.scope.enabled = false), /consent_changed/],
    ['later', (h) => (h.scope.book = 'new'), /approval_ended/],
    ['later', (h) => (h.slot = null), /role_changed/],
    ['later', (h) => (h.active = false), /profile_changed/],
    ['later', (h) => (h.r = null), /model_changed/],
    ['no', () => {}, /filtered/],
    ['', () => {}, /model_empty/],
  ]) {
    const { h, draft, review, submit } = setup()
    draft.includeBook = true
    const a = await review()
    h.action = () => {
      change(h)
      return result
    }
    await assert.rejects(submit(a), code)
    assert.equal(h.sends.length, 1)
    await assert.rejects(submit(a), /approval_ended/)
  }
  const { h, review, submit } = setup()
  const a = await review()
  h.scope.book = 'new'
  await submit(a)
  assert.doesNotMatch(h.sends[0].system, /BOOK_TEXT|new/)
})
test('Unreviewed fields, delayed approval, expiry and double taps cannot start a second call.', async () => {
  const { h, draft, gate, review, submit } = setup()
  for (const bad of [
    { turn: 1 },
    { messages: [] },
    { mine: 'a'.repeat(81) },
    { message: ' ' },
    { message: 'a'.repeat(241) },
    { style: 'x\u0000x' },
    { style: 'a'.repeat(181) },
    { message: '\ud800' },
    { tie: { text: 'friend' } },
    { includeBook: 'y' },
  ]) {
    assert.throws(() => review({ ...draft, ...bad }), /bad_input/)
  }
  const p = await review()
  await gate.request({ op: 'discard', ticket: p.ticket })
  await assert.rejects(submit(p), /approval_ended/)
  const t = await review()
  await assert.rejects(
    gate.request({ op: 'ask', draft, ticket: t.ticket, proof: t.proof, confirm: false }),
    /approval_required/,
  )
  assert.equal(h.sends.length, 0)
  const ctrl = new AbortController()
  let started
  const ready = new Promise((r) => (started = r))
  let reply
  h.action = () =>
    new Promise((resolve) => {
      reply = resolve
      started()
    })
  const first = submit(t, draft, ctrl.signal)
  await ready
  await assert.rejects(submit(t), /approval_ended/)
  const next = await review()
  await assert.rejects(submit(next), /model_busy/)
  ctrl.abort()
  reply('late')
  await assert.rejects(first, /stopped/)
  assert.equal(h.sends.length, 1)
})
test('Provider errors do not resend. All targets share the same rolling trial budget.', async () => {
  const { h, draft, review, submit } = setup()
  h.action = () => {
    throw Error('PRIVATE_PROVIDER')
  }
  for (let i = 0; i < 12; i++) {
    const d = i % 2 ? draft : { ...draft, targetKey: own.key, targetLabel: own.label, tie: '' }
    await assert.rejects(submit(await review(d), d), /model_failed/)
  }
  await assert.rejects(submit(await review()), /model_limit/)
  assert.equal(h.sends.length, 12)
  h.at += 600000
  h.action = null
  await submit(await review())
  assert.equal(h.sends.length, 13)
})

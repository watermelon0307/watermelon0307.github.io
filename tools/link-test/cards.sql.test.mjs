// 自我介紹卡的資料庫規則：欄位檢查、版本、主名片、刪除復原、誰看得到、分享代碼、收藏與收回、傳到聊天室、檢舉。
// 只用本機的臨時 PostgreSQL，不連網。
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270319_warmth_link_cards.sql', async ({ db, person, session, load }) => {
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default \'{}\')')
  await load()
  await load()
  const fails = (p, code) => assert.rejects(p, (e) => e.message.startsWith(code), code)
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name)
    const s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      const r = await s.c.query(
        `select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])),
      )
      return r.rows[0].v
    }
    return p
  }
  const befriend = async (x, y) => { await x.call('request', y.code); await y.call('respond', (await y.call('requests')).incoming[0].id, true) }
  const save = (p, id, data, ver) => p.rpc('card_save', { p_id: id, p_data: data, ...(ver == null ? {} : { p_ver: ver }) })
  const see = async (p, args) => (await p.rpc('card', args)).card
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), d = await join('路人'), kid = await join('小遙')
  await befriend(a, b); await befriend(a, c)
  await db.query('insert into public.warmth_caps values ($1, \'{"minor":true}\')', [kid.uid])
  const text = (l, v) => ({ k: 'text', l, v })

  // ---------- 內容 ----------
  const one = randomUUID()
  {
    const r = await save(a, one, {
      purpose: 'watch', title: '  藍瀨\n', alt: 'Ranse', line: '把喜歡的片段反覆看很多遍的人', template: 'obi', ink: 'red', crop: { x: 0.5, y: 2, s: 9, z: 1 },
      fields: [{ k: 'bar', l: '正在追', v: { t: '葬送的芙莉蓮', n: 18, of: 28, u: '集', extra: 1 } }, { k: 'tags', l: '想補', v: ['蟲師', '', '蟲師', ' 海獸之子 ', 3] }, { k: 'when', l: '時段', v: { d: '1111100', a: 21, b: 26 } },
        { k: 'link', l: '作品', v: { t: '', u: 'https://example.com/a?b=1' } }, { k: 'rows', l: '價目', v: [['頭貼', '800'], ['', ''], ['半身', '1500', '多的']] }, text('劇透', '看完\n再聊')],
    })
    assert.equal(r.title, '藍瀨'); assert.equal(r.main, true, '第一張自動是主名片'); assert.equal(r.ver, 1); assert.equal(r.who, 'friends'); assert.equal(r.code, null)
    assert.deepEqual(r.crop, { x: 0.5, y: 1, s: 4 })
    assert.deepEqual(r.fields[0].v, { t: '葬送的芙莉蓮', n: 18, of: 28, u: '集' })
    assert.deepEqual(r.fields[1].v, ['蟲師', '海獸之子']); assert.deepEqual(r.fields[4].v, [['頭貼', '800'], ['半身', '1500']]); assert.equal(r.fields[5].v, '看完 再聊')
    await fails(save(a, one, { fields: [{ k: 'html', l: 'x', v: '<b>' }] }), 'LINK_BAD')
    await fails(save(a, one, { fields: { k: 'text' } }), 'LINK_BAD')
    await fails(save(a, one, { fields: Array.from({ length: 15 }, () => text('a', 'b')) }), 'LINK_LIMIT')
    await fails(save(a, one, { fields: [{ k: 'when', l: 'x', v: { d: '1111100', a: 21, b: 20 } }] }), 'LINK_BAD')
    for (const u of ['http://example.com', 'javascript:alert(1)', 'https://', 'https://a b.com', 'https://例子.com', 'https://example.com/"><b>']) await fails(save(a, one, { fields: [{ k: 'link', l: 'x', v: { t: '', u } }] }), 'LINK_BAD')
    await fails(save(a, one, { fields: Array.from({ length: 5 }, () => text('長', '字'.repeat(160))) }), 'LINK_LIMIT')
    await fails(save(a, one, { line: '傳裸照' }), 'LINK_SAFETY')
    await fails(save(a, one, { template: 'Bad Name' }), 'LINK_BAD')
    await fails(save(b, one, { title: '搶' }), 'LINK_BAD')
    ok('欄位照種類整理乾淨：多的丟掉、錯的擋下、字數與連結有限制、不安全的字擋下')
  }
  // ---------- 版本 ----------
  {
    const r = await save(a, one, { title: '藍瀨二' }, 1)
    assert.equal(r.ver, 2)
    assert.equal((await save(a, one, { title: '藍瀨二' }, 1)).ver, 2, '內容一樣的重送不算衝突')
    await fails(save(a, one, { title: '藍瀨三' }, 1), 'LINK_STALE')
    assert.equal((await save(a, one, { title: '藍瀨' })).ver, 3, '不給版本就蓋過去')
    assert.equal((await save(a, one, { who: 'me' }, 1)).ver, 3, '改誰看得到不影響內容的版本')
    await save(a, one, { who: 'friends' })
    ok('兩台裝置同時改會擋下來，重送不會，改可見範圍不算改內容')
  }
  // ---------- 照片 ----------
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  {
    const pic = randomUUID(), other = randomUUID(), theirs = randomUUID()
    await a.rpc('media_put', { p_id: pic, p_data: png }); await a.rpc('media_put', { p_id: other, p_data: png }); await b.rpc('media_put', { p_id: theirs, p_data: png })
    assert.equal((await save(a, one, { photo: pic })).photo, pic)
    await fails(save(a, one, { photo: theirs }), 'LINK_BAD'); await fails(save(a, one, { photo: 'nope' }), 'LINK_BAD')
    await save(a, one, { photo: other })
    assert.deepEqual((await run('select media from warmth_link_media_uses where ref = $1', 'card:' + one)).map((x) => x.media), [other], '換照片之後舊的放掉')
    await save(a, one, { photo: null })
    assert.equal((await run('select 1 from warmth_link_media_uses where ref = $1', 'card:' + one)).length, 0)
    ok('照片只能放自己傳完的，換掉或拿掉都會放開舊的')
  }
  // ---------- 主名片、上限、刪除、復原 ----------
  const two = randomUUID(), three = randomUUID()
  {
    await save(a, two, { title: '第二張', purpose: 'game' }); await save(a, three, { title: '複製的', after: one })
    assert.deepEqual((await a.rpc('cards')).cards.map((x) => x.id), [one, three, two], '複製的排在原本那張後面')
    await save(a, two, { main: true })
    assert.deepEqual((await a.rpc('cards')).cards.filter((x) => x.main).map((x) => x.id), [two])
    const r = await a.rpc('card_drop', { p_id: two })
    assert.equal(r.main, one, '主名片刪掉，下一張接手')
    await fails(save(a, two, { title: '改刪掉的' }), 'LINK_NOT_FOUND'); await fails(a.rpc('card_drop', { p_id: two }), 'LINK_NOT_FOUND'); await fails(b.rpc('card_drop', { p_id: one }), 'LINK_NOT_FOUND')
    assert.equal((await a.rpc('card_restore', { p_id: two })).main, true, '復原的時候主名片還給它')
    assert.deepEqual((await a.rpc('cards')).cards.filter((x) => x.main).map((x) => x.id), [two])
    await fails(b.rpc('card_restore', { p_id: two }), 'LINK_NOT_FOUND')
    const more = []; for (let i = 0; i < 17; i++) { more.push(randomUUID()); await save(a, more[i], { title: '第 ' + i }) }
    await fails(save(a, randomUUID(), { title: '第 21 張' }), 'LINK_LIMIT')
    await a.rpc('card_drop', { p_id: more[0] }); await save(a, randomUUID(), { title: '補一張' }); await fails(a.rpc('card_restore', { p_id: more[0] }), 'LINK_LIMIT')
    for (const x of (await a.rpc('cards')).cards) if (![one, two, three].includes(x.id)) await a.rpc('card_drop', { p_id: x.id })
    await db.query("update warmth_link_cards set gone_at = now() - interval '31 days' where gone_at is not null")
    await a.rpc('card_drop', { p_id: three }); assert.equal((await run('select count(*)::int as n from warmth_link_cards where user_id = $1', a.id))[0].n, 3, '三十天前刪掉的真的刪除'); await a.rpc('card_restore', { p_id: three })
    await save(a, one, { main: true })
    ok('主名片永遠剛好一張，最多 20 張，刪掉可以復原，三十天後清掉')
  }
  // ---------- 誰看得到 ----------
  {
    assert.ok(await see(b, { p_id: one })); assert.equal(await see(d, { p_id: one }), null)
    await save(a, one, { who: 'me' }); assert.equal(await see(b, { p_id: one }), null); assert.ok(await see(a, { p_id: one }))
    const tag = (await a.rpc('tag_save', { p_name: '同好', p_members: [b.id] })).id
    await fails(save(a, one, { who: 'tags', tags: [] }), 'LINK_BAD'); await fails(save(a, one, { who: 'tags', tags: [randomUUID()] }), 'LINK_BAD')
    await save(a, one, { who: 'tags', tags: [tag] }); assert.ok(await see(b, { p_id: one })); assert.equal(await see(c, { p_id: one }), null)
    await save(a, one, { who: 'except', tags: [tag] }); assert.equal(await see(b, { p_id: one }), null); assert.ok(await see(c, { p_id: one }))
    await save(a, one, { who: 'tags', people: [c.id, d.id] }); assert.ok(await see(c, { p_id: one })); assert.equal(await see(d, { p_id: one }), null, '名單只收好友')
    await save(a, one, { who: 'all' }); assert.ok(await see(d, { p_id: one }))
    await fails(save(a, one, { who: 'everyone' }), 'LINK_BAD')
    const mine = await see(a, { p_id: one }), theirs = await see(d, { p_id: one })
    assert.ok('who' in mine && 'keeps' in mine); for (const k of ['who', 'tags', 'people', 'keeps', 'hidden', 'main', 'key']) assert.ok(!(k in theirs), '不給別人看 ' + k); assert.ok(!('key' in mine))
    const r = await d.rpc('card', { p_user: a.id }); assert.equal(r.card.id, one, '某個人：給主名片'); assert.equal(r.others.length, 0, '好友才看得到的不列給陌生人'); assert.equal(r.person.state, 'none')
    assert.equal((await b.rpc('card', { p_user: a.id })).others.length, 2)
    await fails(d.rpc('card', {}), 'LINK_BAD')
    ok('只有自己、好友、標籤、不給誰看、所有人，各自看得到的人剛剛好')
  }
  // ---------- 分享代碼、從名片加好友 ----------
  let code
  {
    await save(a, one, { who: 'friends' }); assert.equal((await a.rpc('cards')).cards[0].code, null)
    const r = await a.rpc('card_code', { p_id: one }); code = r.code
    assert.match(code, /^[2-9A-HJ-NP-Z]{12}$/); assert.equal(r.who, 'all'); assert.equal((await a.rpc('card_code', { p_id: one, p_action: 'on' })).code, code, '已經有就用同一組')
    assert.equal((await see(d, { p_code: code.toLowerCase().replace(/(.{4})/g, '$1 ') })).id, one, '小寫、有空格都認得')
    const next = (await a.rpc('card_code', { p_id: one, p_action: 'new' })).code; assert.notEqual(next, code); assert.equal(await see(d, { p_code: code }), null, '換掉之後舊的失效'); code = next
    await save(a, one, { who: 'friends' }); assert.equal(await see(d, { p_code: code }), null, '不是所有人的時候代碼沒有用'); assert.equal((await see(b, { p_id: one })).code, null)
    await save(a, one, { who: 'all' }); assert.equal((await see(d, { p_code: code })).code, code)
    await a.rpc('card_code', { p_id: one, p_action: 'off' }); assert.equal(await see(d, { p_code: code }), null); code = (await a.rpc('card_code', { p_id: one })).code
    await fails(b.rpc('card_code', { p_id: one }), 'LINK_NOT_FOUND'); await fails(a.rpc('card_code', { p_id: one, p_action: 'x' }), 'LINK_BAD')
    await fails(b.rpc('apply', { p_user: randomUUID() }).then((x) => { throw Error(x.state === 'not_found' ? 'LINK_NONE' : x.state) }), 'LINK_NONE')
    await see(d, { p_code: code }); assert.equal((await d.rpc('apply', { p_user: a.id, p_note: '看到你的名片' })).state, 'pending_out')
    const q = (await a.rpc('requests')).incoming.find((x) => x.from.id === d.id); assert.equal(q.source.by, 'card'); assert.equal(q.source.ref, '藍瀨'); await a.rpc('respond', { p_id: q.id, p_accept: false })
    const guess = await join('猜代碼的'); for (let i = 0; i < 40; i++) assert.equal(await see(guess, { p_code: 'ABCDEFGH' + String(2222 + i) }), null)
    await fails(guess.rpc('card', { p_code: code }), 'LINK_RATE')
    ok('代碼 12 碼、換掉就失效、只在所有人時有用、猜太多次會停；申請好友記得是從名片來的')
  }
  // ---------- 收藏 ----------
  {
    await fails(a.rpc('card_keep', { p_id: one }), 'LINK_BAD')
    const r = await b.rpc('card_keep', { p_id: one, p_data: { note: '夏番同好', folder: '同好' } }); assert.equal(r.kept.note, '夏番同好')
    await b.rpc('card_keep', { p_id: one, p_data: { note: '改過的備註' } }); await d.rpc('card_keep', { p_id: one }); await b.rpc('card_keep', { p_id: two })
    let k = await b.rpc('kept'); assert.deepEqual([k.total, k.cards.length, k.folders, k.purposes], [2, 2, [{ name: '同好', n: 1 }], { game: 1, watch: 1 }])
    const mine = k.cards.find((x) => x.id === one); assert.equal(mine.note, '改過的備註'); assert.equal(mine.folder, '同好', '沒寫的不動'); assert.equal(mine.card.title, '藍瀨')
    assert.equal((await see(a, { p_id: one })).keeps, 2); assert.equal((await b.rpc('card', { p_id: one })).kept.folder, '同好')
    await save(a, one, { title: '藍瀨改名', done: true }); assert.equal((await b.rpc('kept', { p_only: { folder: '同好' } })).cards[0].card.title, '藍瀨改名', '收藏的跟著更新')
    assert.equal((await b.rpc('kept', { p_only: { q: '改過' } })).cards.length, 1); assert.equal((await b.rpc('kept', { p_only: { purpose: 'cos' } })).cards.length, 0)
    await save(a, one, { who: 'me' }); k = (await b.rpc('kept')).cards.find((x) => x.id === one)
    assert.equal(k.gone, true); assert.equal(k.name, '藍瀨', '收回之後只剩收藏時的名字'); assert.ok(!k.card && !k.by); assert.equal((await d.rpc('kept')).cards[0].gone, true)
    await save(a, one, { who: 'all', title: '藍瀨' }); assert.equal((await b.rpc('kept')).cards.find((x) => x.id === one).gone, false, '重新開放又看得到')
    await a.rpc('card_drop', { p_id: two }); assert.equal((await b.rpc('kept')).cards.find((x) => x.id === two).gone, true); await a.rpc('card_restore', { p_id: two })
    assert.equal((await b.rpc('card_keep', { p_id: two, p_data: { on: false } })).kept, null); assert.equal((await b.rpc('kept')).total, 1); await b.rpc('card_keep', { p_id: two }); assert.equal((await b.rpc('kept')).total, 2)
    const n = (await b.rpc('kept')).cards[0].n; assert.equal((await b.rpc('kept_drop', { p_n: n })).ok, true); assert.equal((await d.rpc('kept_drop', { p_n: n })).ok, false); assert.equal((await b.rpc('kept')).total, 1); await b.rpc('kept_drop', { p_n: n, p_back: true }); assert.equal((await b.rpc('kept')).total, 2)
    const bare = randomUUID(); await save(a, bare, { title: '', who: 'friends' }); await b.rpc('card_keep', { p_id: bare }); let z = (await b.rpc('kept')).cards.find((x) => x.id === bare); assert.equal(z.name, '藍瀨', '名片上沒寫名字就用本人的名字')
    await a.rpc('card_drop', { p_id: bare }); z = (await b.rpc('kept')).cards.find((x) => x.id === bare); assert.deepEqual([z.gone, z.name], [true, '藍瀨']); await b.rpc('kept_drop', { p_n: z.n })
    await save(a, three, { who: 'me' }); await fails(b.rpc('card_keep', { p_id: three }), 'LINK_NOT_FOUND')
    const row = (await run('select n from warmth_link_card_keeps limit 1'))[0].n
    await db.query("insert into warmth_link_card_keeps(user_id, name, purpose) select $1, '第' || i, 'daily' from generate_series(1, 60) i", [c.id])
    const p1 = await c.rpc('kept'); assert.equal(p1.cards.length, 24); assert.equal(p1.more, true); const p2 = await c.rpc('kept', { p_before: p1.cards.at(-1).n }), p3 = await c.rpc('kept', { p_before: p2.cards.at(-1).n })
    assert.equal(new Set([...p1.cards, ...p2.cards, ...p3.cards].map((x) => x.n)).size, 60); assert.equal(p3.more, false); assert.ok(row)
    ok('收藏有備註和資料夾，永遠是現在的樣子；收回之後只剩名字；拿掉可以放回去；一頁 24 張')
  }
  // ---------- 傳到聊天室 ----------
  {
    const { room } = await a.call('direct', b.id), group = await b.call('group_create', '同好群', [a.id])
    await d.call('request', b.code); await b.call('respond', (await b.call('requests')).incoming[0].id, true); const gid = group.room
    await b.call('invite', gid, [d.id])
    await save(a, one, { who: 'friends' }); assert.equal(await see(d, { p_id: one }), null)
    const m = await a.rpc('send', { p_room: gid, p_kind: 'card', p_body: '', p_meta: { card: { t: 'intro', id: one, title: '假的標題' } }, p_client_id: 'c1' })
    const card = m.meta.card; assert.equal(m.body, '[自我介紹卡] 藍瀨'); assert.equal(card.title, '藍瀨', '標題由伺服器自己查'); assert.equal(card.t, 'intro'); assert.ok(!('code' in card)); assert.match(card.k, /^[2-9A-HJ-NP-Z]{12}$/)
    assert.ok(Buffer.byteLength(JSON.stringify(card)) < 4096)
    assert.ok(await see(d, { p_id: one, p_code: card.k }), '本人傳到群裡，群裡的人打得開'); assert.equal(await see(d, { p_id: one, p_code: 'WRONGKEY2222' }), null); assert.equal(await see(d, { p_code: card.k }), null, '鑰匙不能當代碼用')
    await d.rpc('card_keep', { p_id: one, p_data: { key: card.k } }); assert.equal((await d.rpc('kept')).cards.find((x) => x.id === one).gone, false); assert.ok(await see(d, { p_id: one }), '收藏過的之後不用再帶鑰匙')
    await fails(b.rpc('send', { p_room: room, p_kind: 'card', p_meta: { card: { t: 'intro', id: one } }, p_client_id: 'c0' }), 'LINK_FORBIDDEN')
    await save(a, one, { who: 'all' }); const f = await b.rpc('send', { p_room: gid, p_kind: 'card', p_meta: { card: { t: 'intro', id: one } }, p_client_id: 'c2' }); assert.ok(!('k' in f.meta.card), '轉傳別人的不帶鑰匙'); assert.equal(f.meta.card.code, code)
    await a.rpc('privacy', { p_options: { card: false } }); await fails(b.rpc('send', { p_room: gid, p_kind: 'card', p_meta: { card: { t: 'intro', id: one } }, p_client_id: 'c3' }), 'LINK_FORBIDDEN'); await a.rpc('privacy', { p_options: { card: true } })
    await save(a, one, { who: 'me' }); await fails(a.rpc('send', { p_room: gid, p_kind: 'card', p_meta: { card: { t: 'intro', id: one } }, p_client_id: 'c4' }), 'LINK_FORBIDDEN'); assert.equal(await see(d, { p_id: one, p_code: card.k }), null, '改成只有自己，傳出去的也打不開')
    await save(a, one, { who: 'friends' }); assert.ok(await see(b, { p_id: one })); assert.equal(await see(d, { p_id: one, p_code: card.k }), null, '再開放給好友，以前靠鑰匙看的人不會跟著回來'); assert.equal((await d.rpc('kept')).cards.find((x) => x.id === one).gone, true); await save(a, one, { who: 'me' })
    await fails(d.rpc('send', { p_room: gid, p_kind: 'card', p_meta: { card: { t: 'intro', id: randomUUID() } }, p_client_id: 'c5' }), 'LINK_NOT_FOUND'); await fails(d.rpc('send', { p_room: gid, p_kind: 'card', p_meta: { card: { t: 'intro', id: 'x' } }, p_client_id: 'c6' }), 'LINK_NOT_FOUND')
    await save(a, one, { who: 'all', fields: Array.from({ length: 14 }, (_, i) => text('標籤' + i, '很長的一段內容'.repeat(6))) }); const big = await a.rpc('send', { p_room: gid, p_kind: 'card', p_meta: { card: { t: 'intro', id: one } }, p_client_id: 'c7' })
    assert.ok(Buffer.byteLength(JSON.stringify(big.meta.card)) < 4096, 'payload ' + Buffer.byteLength(JSON.stringify(big.meta.card))); assert.ok(big.meta.card.fields.length >= 5)
    ok('傳到聊天室：內容伺服器自己查、不到 4 KB；本人傳的群裡都打得開，改成只有自己就失效；別人只能轉傳開放的')
  }
  // ---------- 封鎖、檢舉、保護帳號 ----------
  {
    await save(a, one, { who: 'all', fields: [] })
    await d.rpc('card', { p_code: code }); await a.call('block', d.id)
    assert.equal(await see(d, { p_code: code }), null); assert.equal(await see(d, { p_id: one }), null); assert.equal((await d.rpc('kept')).cards.find((x) => x.id === one).gone, true); await a.call('unblock', d.id); assert.ok(await see(d, { p_id: one }))
    await db.query(await readFile(new URL('../../supabase/migrations/20270326_warmth_link_reach.sql', import.meta.url), 'utf8')) // 送出檢舉的那一支在後面的檔案
    const x = await join('甲'), y = await join('乙'); for (const p of [x, y]) await see(p, { p_code: code })
    await fails(a.rpc('report_item', { p_kind: 'card', p_ref: one, p_reason: '騷擾' }), 'LINK_BAD'); await fails(x.rpc('report_item', { p_kind: 'card', p_ref: randomUUID(), p_reason: '騷擾' }), 'LINK_NOT_FOUND')
    assert.equal((await x.rpc('report_item', { p_kind: 'card', p_ref: one, p_reason: '侵權' })).hidden, false); await y.rpc('report_item', { p_kind: 'card', p_ref: one, p_reason: '侵權' })
    assert.ok(await see(b, { p_id: one })); assert.equal((await d.rpc('report_item', { p_kind: 'card', p_ref: one, p_reason: '侵權' })).hidden, true)
    assert.equal(await see(b, { p_id: one }), null); assert.equal((await see(a, { p_id: one })).hidden, true); await fails(a.rpc('send', { p_room: (await a.call('direct', b.id)).room, p_kind: 'card', p_meta: { card: { t: 'intro', id: one } }, p_client_id: 'c8' }), 'LINK_FORBIDDEN')
    assert.equal((await run("select evidence from warmth_link_reports where kind = 'card' limit 1"))[0].evidence.title, '藍瀨')
    const k = randomUUID(); await save(kid, k, { title: '小遙', who: 'all' }); await fails(kid.rpc('card_code', { p_id: k }), 'LINK_FORBIDDEN'); assert.equal((await kid.rpc('cards')).protected, true)
    await db.query('update warmth_link_cards set code = $2 where id = $1', [k, 'KKKKKKKKKKKK']); assert.equal(await see(d, { p_code: 'KKKKKKKKKKKK' }), null); assert.equal(await see(d, { p_id: k }), null); assert.equal((await see(kid, { p_id: k })).code, null)
    await kid.call('request', b.code); await b.call('respond', (await b.call('requests')).incoming.find((r) => r.from.id === kid.id).id, true); assert.ok(await see(b, { p_id: k }), '好友看得到')
    const { room } = await kid.call('direct', b.id), sent = await kid.rpc('send', { p_room: room, p_kind: 'card', p_meta: { card: { t: 'intro', id: k } }, p_client_id: 'c9' }); assert.ok(!('k' in sent.meta.card) && !('code' in sent.meta.card), '保護中的帳號傳出去不帶鑰匙')
    ok('封鎖兩邊都看不到；三個人檢舉先藏起來；保護中的帳號沒有代碼，所有人只到好友')
  }
  // ---------- 註銷 ----------
  {
    await db.query('delete from auth.users where id = $1', [a.uid]).catch(() => db.query('delete from public.warmth_link_profiles where id = $1', [a.id]))
    const k = (await b.rpc('kept')).cards; assert.ok(k.length && k.every((x) => x.gone)); assert.equal((await run('select count(*)::int as n from warmth_link_cards where user_id = $1', a.id))[0].n, 0)
    assert.equal((await b.rpc('kept_drop', { p_n: k[0].n })).ok, true)
    ok('對方註銷之後，收藏夾只剩名字，也拿得掉')
  }
  for (const f of ['cards', 'card', 'card_save', 'card_drop', 'card_restore', 'card_code', 'card_keep', 'kept', 'kept_drop']) assert.ok((await run("select 1 from pg_proc where proname = 'warmth_link_' || $1", f)).length)
})
console.log('自我介紹卡 SQL 全部通過')

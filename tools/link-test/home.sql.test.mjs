// 個人主頁、留言板、來訪足跡的資料規則：給誰看、方塊各自的對象、版本衝突、悄悄話、兩邊都開才有足跡、分享與檢舉。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270318_warmth_link_home.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const wire = (s) => async (fn, args = {}) => {
    const k = Object.keys(args)
    return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
      k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !(Array.isArray(args[x]) && /_ids$/.test(x)) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
  }
  const join = async (name) => { const p = await person(name); p.rpc = wire(await session(p)); p.again = async () => wire(await session(p)); return p }
  const pal = async (x, y) => { await x.call('request', y.code); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); await y.call('respond', q.id, true) }
  const me = await join('藍瀨'), tagged = await join('阿落'), friend = await join('Haru'), stranger = await join('路人'), foe = await join('討厭鬼')
  await pal(me, tagged); await pal(me, friend); await pal(me, foe); await pal(tagged, friend)
  const tag = (await me.call('tag_save', null, '繪師', 3, [tagged.id])).id
  await foe.call('block', me.id)
  const all = [me, tagged, friend, stranger, foe], open = async (p, u = me) => (await p.rpc('home', { p_user: u.id })).open
  const set = (patch, rev = null) => me.rpc('home_set', { p_patch: patch, p_rev: rev })
  const kinds = (h) => (h.blocks || []).map((b) => b.id)

  // ---------- 還沒動過的主頁 ----------
  let h = await me.rpc('home')
  assert.equal(h.mine, true); assert.equal(h.rev, 0); assert.equal(h.set.who, 'friends'); assert.equal(h.at, undefined); assert.ok(kinds(h).includes('guests'))
  h = await friend.rpc('home', { p_user: me.id }); assert.equal(h.open, true); assert.equal(h.person.nickname, '藍瀨'); assert.equal(h.set, undefined); assert.equal(h.rev, undefined); assert.equal(h.can.write, true)
  assert.equal(await one('select count(*)::int v from public.warmth_link_homes'), 0, '只是看看不會多一列')
  ok('沒有編輯過的主頁也打得開，預設好友看得到')

  // ---------- 整頁給誰看 ----------
  const shut = JSON.stringify({ id: me.id, open: false })
  const seen = async () => Promise.all(all.map((p) => open(p)))
  for (const [who, want] of [[{ who: 'all' }, [true, true, true, true, false]], [{ who: 'friends' }, [true, true, true, false, false]], [{ who: 'tags', tags: [tag] }, [true, true, false, false, false]],
    [{ who: 'except', tags: [tag] }, [true, false, true, false, false]], [{ who: 'tags', people: [friend.id, stranger.id] }, [true, false, true, false, false]], [{ who: 'me' }, [true, false, false, false, false]]]) {
    const r = await set(who); assert.equal(r.set.who, who.who); assert.deepEqual(await seen(), want, JSON.stringify(who))
  }
  assert.equal((await set({ who: 'tags', people: [stranger.id] })).set.who, 'me', '名單裡沒有一個是好友，就當只有自己看')
  assert.equal((await set({ who: 'tags', tags: [(await friend.call('tag_save', null, '別人的', 1, [])).id] })).set.who, 'me', '別人的標籤不算')
  await fails(set({ who: '大家' }), 'LINK_BAD')
  await set({ who: 'friends' })
  // 看不到的每一種情況，回應都一模一樣
  const nobody = id(); const flat = (j) => JSON.stringify({ id: j.id === nobody ? me.id : j.id, open: j.open }) + Object.keys(j).length
  assert.deepEqual([flat(await stranger.rpc('home', { p_user: me.id })), flat(await foe.rpc('home', { p_user: me.id })), flat(await stranger.rpc('home', { p_user: nobody }))], [shut + 2, shut + 2, shut + 2])
  assert.equal((await stranger.rpc('guestbook', { p_user: me.id })).open, false); assert.equal((await stranger.rpc('guestbook', { p_user: nobody })).open, false)
  ok('所有人、好友、指定標籤、不給誰看、只有我、封鎖：每一種都對；看不到的理由從外面分不出來')

  // ---------- 保護中的帳號 ----------
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)')
  const guard = (p, on) => db.query(on ? `insert into public.warmth_caps values ($1,'{"minor":true}') on conflict (user_id) do update set caps = excluded.caps` : 'delete from public.warmth_caps where user_id = $1', [p.uid])
  await guard(me, true); assert.equal((await set({ who: 'all' })).set.who, 'friends', '保護中的帳號不能對所有人開'); assert.equal(await open(stranger), false)
  await db.query(`update public.warmth_link_homes set who = 'all' where user_id = $1`, [me.id]); assert.equal(await open(stranger), false, '之前是公開的，開始保護之後陌生人也看不到'); assert.equal(await open(friend), true)
  await guard(me, false)
  ok('保護中的帳號，陌生人一律看不到')

  // ---------- 內容與方塊各自的對象 ----------
  const png = 'data:image/png;base64,' + Buffer.from('hello').toString('base64'), pic = async (p) => { const x = id(); await p.rpc('media_put', { p_id: x, p_data: png, p_info: {} }); return x }
  const cover = await pic(me), p1 = await pic(me), p2 = await pic(me), book = await pic(me), notMine = await pic(friend)
  const T = (i, text, o = {}) => ({ id: i, type: 'text', size: 'full', data: { look: 'plain', text }, ...o })
  h = await set({ who: 'all', style: 'diary', accent: 3, cover: { k: 'photo', id: cover, x: 30, y: 70, extra: 1 }, guests: 'friends',
    facts: [{ k: 'place', v: '台北', all: true }, { k: 'birth', v: '03-07' }, { k: 'star', v: '雙魚座' }, { k: 'own', t: '推し', v: '海' }, { k: 'hack', v: 'x' }],
    layout: [T('aa', '公開的話\n第二行', { hack: 1 }), T('bb', '只給好友看的話', { who: 'friends' }), T('cc', '只給繪師看的話', { who: 'tags', tags: [tag], size: 'half' }), T('dd', '藏起來的話', { off: true }), T('ee', '只有我', { who: 'me' }), T('ff', '不給繪師的話', { who: 'except', tags: [tag] }),
      { id: 'gg', type: 'photos', size: 'full', who: 'friends', data: { look: 'wall', items: [{ id: p1, cap: '海', w: 800, h: 600 }, { id: notMine }, { id: p2 }] } }, { id: 'hh', type: 'now', data: { items: [{ k: 'read', t: '海街日記', by: '吉田秋生', img: book }, { k: 'nope', t: 'x' }, { k: 'watch', t: '' }] } },
      { id: 'ii', type: 'dates', data: { items: [{ t: '認識的那天', d: '2024-03-04' }, { t: '漫展', d: '2027-02-10', y: true }] } }, { id: 'jj', type: 'links', data: { items: [{ t: '作品集', u: 'https://example.com/a?b=1' }] } }, { id: 'kk', type: 'guests' }, { id: 'll', type: 'guests' }, T('mm', '   ')] })
  assert.equal(h.set.who, 'all'); assert.deepEqual(h.cover, { k: 'photo', id: cover, x: 30, y: 70 }); assert.deepEqual(h.facts.map((f) => f.k), ['place', 'birth', 'star', 'own'])
  assert.deepEqual(kinds(h), ['aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'gg', 'hh', 'ii', 'jj', 'kk']); assert.equal(h.blocks[0].hack, undefined); assert.equal(h.blocks[0].data.text, '公開的話\n第二行')
  assert.deepEqual(h.blocks[6].data.items.map((x) => x.id), [p1, p2], '別人的照片放不進來'); assert.deepEqual(h.blocks[7].data.items, [{ k: 'read', t: '海街日記', by: '吉田秋生', img: book }])
  const see = async (p) => p.rpc('home', { p_user: me.id })
  assert.deepEqual(kinds(await see(tagged)), ['aa', 'bb', 'cc', 'gg', 'hh', 'ii', 'jj', 'kk'])
  assert.deepEqual(kinds(await see(friend)), ['aa', 'bb', 'ff', 'gg', 'hh', 'ii', 'jj', 'kk'])
  const out = await see(stranger); assert.deepEqual(kinds(out), ['aa', 'hh', 'ii', 'jj'], '陌生人看到比較少的那一份，留言板也不在裡面')
  assert.deepEqual(out.facts, [{ k: 'place', v: '台北' }]); assert.equal(out.guests, undefined); assert.equal(out.can.write, false); assert.equal(out.can.add, true); assert.equal(out.person.mood, undefined)
  for (const [p, never] of [[tagged, ['不給繪師', '藏起來', '只有我']], [friend, ['只給繪師', '藏起來', '只有我', tag]], [stranger, ['只給好友', '只給繪師', '藏起來', '只有我', '不給繪師', p1, '03-07', '推し', tag]]]) {
    const s = JSON.stringify(await see(p)); for (const w of never) assert.ok(!s.includes(w), p.nickname + ' 看到了：' + w)
    for (const k of ['"off"', '"who"', '"tags"', '"rev"', '"set"', '"all"']) assert.ok(!s.includes(k), p.nickname + ' 的回應裡有 ' + k)
  }
  assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where ref = $1', 'home:' + me.id), 4)
  await set({ cover: { k: 'art', n: 'linen' }, layout: (await me.rpc('home')).blocks.filter((b) => b.id !== 'gg') })
  assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where ref = $1', 'home:' + me.id), 1, '拿掉的照片不再佔著')
  assert.equal((await me.rpc('home')).set.who, 'all', '沒給的欄位不動')
  ok('每一塊各自的對象都對；看不到的內容、數目、標籤都不會出現在回應裡；照片只收自己的')

  // ---------- 亂給的內容 ----------
  await fails(set({ style: 'neon' }), 'LINK_BAD'); await fails(set({ layout: [{ id: 'aa', type: 'script' }] }), 'LINK_BAD'); await fails(set({ layout: [T('aa', 'x'), T('aa', 'y')] }), 'LINK_BAD'); await fails(set({ layout: 'x' }), 'LINK_BAD'); await fails(set([]), 'LINK_BAD')
  for (const u of ['javascript:alert(1)', 'http://localhost/x', 'https://user@evil.com/', 'https://a.com/<b>', 'ftp://a.com', '//a.com', 'https://']) await fails(set({ layout: [{ id: 'aa', type: 'links', data: { items: [{ u }] } }] }), 'LINK_BAD')
  await fails(set({ layout: [{ id: 'aa', type: 'dates', data: { items: [{ t: 'x', d: '2026-02-30' }] } }] }), 'LINK_BAD'); await fails(set({ facts: [{ k: 'birth', v: '2000-01-01' }] }), 'LINK_BAD')
  await fails(set({ layout: Array.from({ length: 25 }, (_, i) => T('b' + i, 'x')) }), 'LINK_LIMIT'); await fails(set({ layout: [{ id: 'aa', type: 'photos', data: { items: Array(10).fill({ id: p1 }) } }] }), 'LINK_LIMIT')
  await fails(set({ layout: Array.from({ length: 24 }, (_, i) => T('b' + i, '長'.repeat(400))) }), 'LINK_TOO_BIG'); await fails(set({ layout: [T('aa', '傳裸照給我')] }), 'LINK_SAFETY')
  assert.equal((await set({ layout: [T('aa', '字'.repeat(900)), T('bb', 'a\u0000b\u0007c'.replace('\u0000', ''), {}), { id: 'cc', type: 'guests' }] })).blocks[0].data.text.length, 400)
  ok('樣式、網址、日期、數量、大小都有檢查')

  // ---------- 兩台裝置 ----------
  const phone = me.rpc, pad = await me.again(), rev = (await me.rpc('home')).rev
  h = await phone('home_set', { p_patch: { style: 'wall' }, p_rev: rev }); assert.equal(h.rev, rev + 1)
  const clash = await pad('home_set', { p_patch: { style: 'post' }, p_rev: rev }); assert.equal(clash.conflict, true); assert.equal(clash.home.style, 'wall'); assert.equal(clash.home.rev, rev + 1)
  const race = await Promise.all([phone('home_set', { p_patch: { accent: 1 }, p_rev: rev + 1 }), pad('home_set', { p_patch: { accent: 2 }, p_rev: rev + 1 })])
  assert.equal(race.filter((r) => r.conflict).length, 1, '同時發布只有一台會成功'); assert.equal((await me.rpc('home')).rev, rev + 2)
  ok('兩台裝置同時改，後面那台會收到衝突，不會蓋掉前一台')

  // ---------- 預覽 ----------
  await friend.call('friend_set', me.id, JSON.stringify({ remark: '那個人' })); await friend.call('friend_set', tagged.id, JSON.stringify({ remark: '小祕密' }))
  await tagged.rpc('guestbook_put', { p_id: id(), p_user: me.id, p_body: '路過留一張' })
  const draft = { who: 'all', layout: [T('aa', '公開'), T('bb', '好友限定', { who: 'friends' }), T('cc', '給繪師', { who: 'tags', tags: [tag] }), { id: 'dd', type: 'guests' }] }
  let v = await me.rpc('home_preview', { p_as: null, p_draft: draft }); assert.deepEqual(kinds(v), ['aa']); assert.equal(v.person.state, 'none'); assert.equal(v.mine, false)
  v = await me.rpc('home_preview', { p_as: friend.id, p_draft: draft }); assert.deepEqual(kinds(v), ['aa', 'bb', 'dd']); assert.equal(v.person.state, 'friend'); assert.equal(v.guests.n, 1)
  assert.ok(!/那個人|小祕密/.test(JSON.stringify(v)), '預覽看得到對方給別人的備註'); assert.deepEqual(kinds(await me.rpc('home_preview', { p_as: tagged.id, p_draft: draft })), ['aa', 'bb', 'cc', 'dd'])
  await friend.call('block', tagged.id); assert.equal((await me.rpc('home_preview', { p_as: friend.id, p_draft: draft })).guests.n, 1, '從預覽看不出好友封鎖了誰'); await friend.call('unblock', tagged.id)
  await fails(me.rpc('home_preview', { p_as: stranger.id }), 'LINK_NOT_FRIEND'); assert.equal((await me.rpc('home_preview', { p_as: null, p_draft: { who: 'friends' } })).open, false)
  assert.notDeepEqual(kinds(await me.rpc('home')), ['aa', 'bb', 'cc', 'dd'], '預覽不會存起來')
  ok('用陌生人、某位好友的眼光預覽還沒發布的樣子，而且不洩漏對方的備註和封鎖')

  // ---------- 留言板 ----------
  await set(draft); await db.query('delete from public.warmth_link_guestbook')
  const put = (p, body, o = {}, u = me) => p.rpc('guestbook_put', { p_id: o.id || id(), p_user: u.id, p_body: body, p_opts: o }), act = (p, n, a, t = '') => p.rpc('guestbook_act', { p_id: n, p_action: a, p_text: t }), read = (p, o = {}) => p.rpc('guestbook', { p_user: me.id, ...o })
  const k1 = id(); const n1 = await put(friend, ' 第一次來\n\n\n\n海很好看 ', { id: k1, paper: 3 }); assert.equal(n1.body, '第一次來\n\n海很好看'); assert.equal(n1.paper, 3)
  assert.equal((await put(friend, '重送', { id: k1 })).body, '第一次來\n\n海很好看'); await fails(put(tagged, '搶編號', { id: k1 }), 'LINK_BAD')
  const whisper = await put(tagged, '只跟你說', { secret: true }); let g = await read(me); assert.equal(g.n, 2); assert.equal(g.notes[0].secret, true); assert.deepEqual(new Set(g.people.map((p) => p.id)), new Set([me.id, friend.id, tagged.id]))
  g = await read(friend); assert.equal(g.n, 1, '悄悄話不算進別人看到的數目'); assert.ok(!JSON.stringify(g).includes('只跟你說')); assert.equal((await see(friend)).guests.n, 1); assert.equal((await read(tagged)).n, 2)
  assert.equal((await read(stranger)).open, false, '主頁公開，留言板還是只給好友'); await fails(put(stranger, '嗨'), 'LINK_FORBIDDEN'); await fails(put(stranger, '嗨', {}, { id: nobody }), 'LINK_FORBIDDEN'); await fails(put(foe, '嗨'), 'LINK_FORBIDDEN')
  await fails(put(friend, '  '), 'LINK_BAD'); await fails(put(friend, '發裸照'.replace('發', '傳')), 'LINK_SAFETY'); await fails(put(friend, '圖', { photo: p1 }), 'LINK_BAD')
  const shot = await pic(friend), withPic = await put(friend, '', { photo: shot }); assert.equal(withPic.photo, shot); assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where ref = $1', 'slip:' + withPic.id), 1)
  // 主人的動作
  assert.equal((await act(me, n1.id, 'reply', '謝謝你來')).reply, '謝謝你來'); assert.equal((await read(friend)).notes.find((x) => x.id === n1.id).reply, '謝謝你來')
  await act(me, n1.id, 'pin'); g = await read(friend); assert.deepEqual(g.pinned.map((x) => x.id), [n1.id]); assert.ok(!g.notes.some((x) => x.id === n1.id))
  await act(me, withPic.id, 'hide'); assert.equal((await read(tagged)).n, 2, '收起來的別人看不到'); g = await read(friend); assert.ok(g.notes.some((x) => x.id === withPic.id && x.hidden === undefined), '寫的人自己還看得到'); await act(me, withPic.id, 'show')
  for (const a of ['reply', 'pin', 'hide', 'delete']) await fails(act(tagged, n1.id, a, 'x'), 'LINK_NOT_FOUND'); await fails(act(friend, n1.id, 'pin'), 'LINK_NOT_FOUND'); await fails(act(me, n1.id, 'burn'), 'LINK_BAD'); await fails(act(me, id(), 'delete'), 'LINK_NOT_FOUND')
  assert.equal((await act(friend, n1.id, 'delete')).gone, true); assert.equal((await read(me)).n, 2); await fails(act(me, n1.id, 'restore'), 'LINK_TOO_LATE'); await fails(act(me, n1.id, 'reply', 'x'), 'LINK_NOT_FOUND'); await act(friend, n1.id, 'restore'); assert.equal((await read(me)).pinned.length, 1, '復原之後還釘著')
  await act(me, n1.id, 'delete'); await db.query(`update public.warmth_link_guestbook set gone_at = now() - interval '2 hours' where id = $1`, [n1.id]); await fails(act(me, n1.id, 'restore'), 'LINK_TOO_LATE')
  await act(friend, withPic.id, 'delete'); await db.query(`update public.warmth_link_guestbook set gone_at = now() - interval '2 hours' where gone_at is not null`); assert.equal(await one('select public.warmth_link__home_sweep() v'), 2)
  assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where ref = $1', 'slip:' + withPic.id), 0, '字條清掉，照片也放掉')
  ok('留言、悄悄話、回覆、釘選、收起來、刪除與復原；重送不會變兩張；別人動不了')

  // ---------- 誰可以留言、上限、分頁 ----------
  await set({ guests: 'all' }); assert.equal((await read(stranger)).open, true); await put(stranger, '從動態過來的'); await fails(put(stranger, '圖', { photo: await pic(stranger) }), 'LINK_FORBIDDEN'); await put(stranger, '二'); await put(stranger, '三'); await fails(put(stranger, '四'), 'LINK_LIMIT')
  await guard(tagged, true); const kid = await put(tagged, '保護中的帳號寫的'); assert.ok(!JSON.stringify(await read(stranger)).includes(tagged.id), '陌生人看不到保護中的帳號'); assert.ok(!(await read(stranger)).notes.some((x) => x.id === kid.id)); assert.ok((await read(friend)).notes.some((x) => x.id === kid.id) === false, '跟他不是好友的也看不到')
  await guard(tagged, false); await guard(stranger, true); assert.equal((await read(stranger)).open, false, '保護中的帳號不在陌生人那裡留名'); await guard(stranger, false)
  await set({ guests: 'off' }); assert.equal((await read(friend)).can.write, false); assert.equal((await read(friend)).open, true); await fails(put(friend, '還能寫嗎'), 'LINK_FORBIDDEN'); assert.equal((await read(stranger)).open, false)
  await set({ guests: 'friends', layout: draft.layout.map((b) => (b.type === 'guests' ? { ...b, who: 'tags', tags: [tag] } : b)) }); assert.equal((await read(friend)).open, false, '這一塊只給繪師，整本也只給繪師'); await fails(put(friend, '繞過去'), 'LINK_FORBIDDEN'); assert.equal((await read(tagged)).open, true)
  await set({ layout: draft.layout.filter((b) => b.type !== 'guests') }); assert.equal((await read(tagged)).open, false, '拿掉留言板就關上'); assert.equal((await read(me)).open, true); await set(draft)
  await db.query('delete from public.warmth_link_guestbook')
  const lanes = await Promise.all(Array.from({ length: 13 }, () => friend.again())); const flood = await Promise.allSettled(lanes.map((r, i) => r('guestbook_put', { p_id: id(), p_user: me.id, p_body: '第 ' + i })))
  assert.equal(flood.filter((x) => x.status === 'fulfilled').length, 10, '同時送也只收得到一天的上限'); assert.ok(flood.filter((x) => x.status === 'rejected').every((x) => x.reason.message.startsWith('LINK_LIMIT')))
  await db.query('delete from public.warmth_link_guestbook')
  for (let i = 0; i < 45; i++) await db.query(`insert into public.warmth_link_guestbook(id, home, author, body, at) values ($1, $2, $3, $4, now() - $5 * interval '1 hour')`, [id(), me.id, friend.id, '第 ' + i, Math.floor(i / 2)])
  const got = []; let cur = null, pages = 0; do { const r = await read(tagged, { p_before: cur }); got.push(...r.notes.map((x) => x.id)); cur = r.more ? r.notes.at(-1).id : null; pages++ } while (cur && pages < 9)
  assert.equal(pages, 3); assert.equal(new Set(got).size, 45, '分頁不漏、不重複，時間一樣的也是')
  const three = (await read(me)).notes.slice(0, 4); for (const x of three.slice(0, 3)) await act(me, x.id, 'pin'); await fails(act(me, three[3].id, 'pin'), 'LINK_LIMIT')
  const known = Object.fromEntries((await read(me)).people.map((p) => [p.id, p.face])); assert.ok((await read(me, { p_known: known })).people.every((p) => p.avatar == null && p.face))
  ok('主人決定誰能留言；陌生人每天三張、不能附圖；分頁不漏不重')

  // ---------- 封鎖之後 ----------
  await friend.call('block', me.id); assert.equal((await read(me)).n, 0, '封鎖之後字條兩邊都不見'); assert.equal((await read(tagged)).n, 0); assert.equal((await friend.rpc('home', { p_user: me.id })).open, false)
  await friend.call('unblock', me.id); await pal(friend, me); assert.equal((await read(tagged)).n, 45)
  ok('互相封鎖就看不到對方的主頁和字條')

  // ---------- 來訪 ----------
  await set({ who: 'all' }); const visit = (p, u = me) => p.rpc('home_visit', { p_user: u.id }), log = (p) => p.rpc('visitors'), sw = (p, on, show = null) => p.rpc('visitors_set', { p_on: on, p_show: show })
  assert.equal((await log(me)).on, false, '預設關著'); assert.equal((await visit(friend)).ok, false)
  await sw(me, true); assert.equal((await visit(friend)).ok, false, '只有主人開，不會記'); assert.equal((await see(friend)).can.trace, false)
  await sw(friend, true); assert.equal((await see(friend)).can.trace, true); assert.equal((await visit(friend)).ok, true); await visit(friend); await visit(friend); assert.deepEqual((await log(me)).in.map((x) => x.id), [friend.id], '一天一筆')
  await db.query(`update public.warmth_link_visits set day = day - 1, at = at - interval '1 day'`); await visit(friend); let l = await log(me); assert.equal(l.in.length, 2); assert.equal(l.people.length, 1); assert.deepEqual((await log(friend)).out.map((x) => x.id), [me.id, me.id])
  assert.equal((await see(friend)).seen, undefined, '數目預設不寫出來'); assert.equal((await me.rpc('home')).seen, 1); await sw(me, null, true); assert.equal((await see(stranger)).seen, 1)
  await sw(tagged, true); await visit(tagged); assert.equal((await log(me)).in.length, 3); await sw(tagged, false); assert.equal((await log(me)).in.length, 2, '關掉足跡，留下的也一起收走'); assert.equal((await log(tagged)).in.length, 0)
  assert.equal((await friend.rpc('visit_clear', { p_user: me.id })).gone, 2); assert.equal((await log(me)).in.length, 0)
  await visit(friend); await sw(me, false); l = await log(me); assert.equal(l.in.length, 0, '自己關掉就看不到別人的'); assert.equal((await see(friend)).seen, undefined); await sw(me, true); assert.equal((await log(me)).in.length, 1)
  await sw(stranger, true); await guard(stranger, true); assert.equal((await visit(stranger)).ok, false, '保護中的帳號不在陌生人那裡留足跡'); await guard(stranger, false); assert.equal((await visit(stranger)).ok, true)
  assert.equal((await visit(friend, foe)).ok, false); assert.equal((await visit(friend, { id: nobody })).ok, false); assert.equal((await visit(me)).ok, false)
  await db.query(`update public.warmth_link_visits set at = now() - interval '31 days'`); assert.equal((await log(me)).in.length, 0); await one('select public.warmth_link__home_sweep() v'); assert.equal(await one('select count(*)::int v from public.warmth_link_visits'), 0)
  ok('兩邊都打開才有足跡；一天一筆、留三十天；關掉就收回；主人寫出來別人才看得到數目')

  // ---------- 從主頁加好友 ----------
  assert.equal(await one('select via v from public.warmth_link_looks where viewer = $1 and pid = $2', stranger.id, me.id), 'home'); assert.equal((await stranger.call('apply', me.id, '看了你的主頁')).state, 'pending_out')
  await db.query(`update public.warmth_link_looks set via = 'invite', ref = 'CODE' where viewer = $1`, [stranger.id]); await see(stranger); assert.equal(await one('select via v from public.warmth_link_looks where viewer = $1 and pid = $2', stranger.id, me.id), 'invite', '不蓋掉原本的來源')
  ok('從公開主頁來的人可以送好友申請，來源記得是主頁')

  // ---------- 卡片、檢舉 ----------
  const card = (p, u = me.id) => one('select public.warmth_link__card_home($1, null, $2) v', p.id, JSON.stringify({ t: 'home', id: u, title: '假的名字' }))
  await me.call('profile_set', null, null, '等海把字寫完'); await set({ cover: { k: 'photo', id: cover } })
  assert.deepEqual(await card(friend), { id: me.id, title: '藍瀨', sub: '等海把字寫完', cover, body: '[個人主頁] 藍瀨' })
  await set({ who: 'friends' }); await fails(card(friend), 'LINK_FORBIDDEN'); assert.equal((await card(me)).title, '藍瀨'); await fails(card(stranger), 'LINK_FORBIDDEN'); await fails(card(me, '不是編號'), 'LINK_FORBIDDEN')
  const room = (await me.call('direct', friend.id)).room, sent = await me.call('send', room, 'card', '', JSON.stringify({ card: { t: 'home', id: me.id, title: '假的' } }), id()); assert.equal((sent.message || sent).meta.card.title, '藍瀨')
  const proof = (p, kind, ref) => one(`select public.warmth_link__evidence_${kind}($1, $2) v`, p.id, ref)
  await set({ layout: [T('aa', '公開的話'), T('bb', '只有我', { who: 'me' }), { id: 'cc', type: 'guests' }] })
  let e = await proof(friend, 'home', me.id); assert.equal(e.target, me.id); assert.ok(e.evidence.text.includes('公開的話')); assert.ok(!JSON.stringify(e).includes('只有我')); await fails(proof(stranger, 'home', me.id), 'LINK_NOT_FOUND'); await fails(proof(friend, 'home', 'x'), 'LINK_NOT_FOUND')
  const bad = (await tagged.rpc('guestbook_put', { p_id: id(), p_user: me.id, p_body: '不好的話' })).id, hush = (await tagged.rpc('guestbook_put', { p_id: id(), p_user: me.id, p_body: '悄悄話', p_opts: { secret: true } })).id
  e = await proof(friend, 'guestbook', bad); assert.equal(e.target, tagged.id); assert.equal(e.evidence.text, '不好的話'); await fails(proof(friend, 'guestbook', hush), 'LINK_NOT_FOUND'); assert.equal((await proof(me, 'guestbook', hush)).target, tagged.id); await fails(proof(stranger, 'guestbook', bad), 'LINK_NOT_FOUND')
  await db.query('select public.warmth_link__hide_guestbook($1)', [bad]); assert.ok(!(await read(friend)).notes.some((x) => x.id === bad)); assert.equal((await read(me)).notes.find((x) => x.id === bad).held, true)
  await db.query('select public.warmth_link__hide_home($1)', [me.id]); assert.equal(await open(friend), false); h = await me.rpc('home'); assert.equal(h.open, true); assert.equal(h.set.held, true); assert.equal((await set({ style: 'mag' })).set.held, true, '重新發布不會自己解除'); await db.query('update public.warmth_link_homes set held_at = null')
  await db.query('select public.warmth_link__hide_home($1), public.warmth_link__hide_guestbook($2)', ['x', 'x'])
  ok('卡片的字由伺服器查、只能分享自己的或公開的；檢舉只收看得到的內容，藏起來之後主人知道')

  // ---------- 草稿的照片、離開 ----------
  const d1 = await pic(me); assert.deepEqual((await me.rpc('home_draft', { p_ids: [d1, notMine] })).kept, [d1]); await me.rpc('pref_set', { p_key: 'draft:home', p_value: { a: 1 } }); await one('select public.warmth_link__home_sweep() v')
  assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where media = $1', d1), 1, '還有草稿就留著'); await me.rpc('pref_set', { p_key: 'draft:home', p_value: null }); await one('select public.warmth_link__home_sweep() v'); assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where media = $1', d1), 0)
  await sw(tagged, true); await sw(me, true); await visit(tagged); await db.query('delete from public.warmth_link_profiles where id = $1', [tagged.id]); assert.equal((await log(me)).in.length, 0); assert.ok(!(await read(me)).notes.some((x) => x.by === tagged.id))
  await db.query('delete from public.warmth_link_profiles where id = $1', [me.id]); for (const t of ['homes', 'guestbook', 'visits']) assert.equal(await one(`select count(*)::int v from public.warmth_link_${t} where ${t === 'homes' ? 'user_id' : 'home'} = $1`, me.id), 0)
  ok('草稿的照片留到草稿不在；帳號離開，主頁、字條、足跡一起清掉')
})

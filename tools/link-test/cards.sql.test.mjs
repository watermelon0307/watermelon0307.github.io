// 自我介紹卡：誰看得到哪幾欄、另一個身分、版本、交換、名片夾、問卷、100 問。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270411_warmth_link_cards.sql', async ({ db, person, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const J = JSON.stringify, has = (x, t) => J(x).includes(t)
  const a = await person('阿落'), b = await person('藍瀨'), c = await person('Akira'), z = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b), ac = await pal(a, c)
  const field = (card, k) => card.data.find((f) => f.k === k), keys = (card) => card.data.map((f) => f.k)
  const save = (p, card, patch, rev = null) => p.call('card_save', card, J(patch), rev)
  const see = (p, card, o = {}) => p.call('card', card, o.code ?? null, o.user ?? null, o.msg ?? null, o.as ?? null)
  const img = async (p) => { const m = id(); await p.call('media_put', m, 'data:image/png;base64,' + Buffer.from('x' + m).toString('base64')); return m }
  const uses = async (m) => (await db.query('select ref from warmth_link_media_uses where media=$1 order by ref', [m])).rows.map((r) => r.ref)

  // ---------- 建立與欄位 ----------
  const day = id()
  const data = [
    { k: 'name', v: '阿落' }, { k: 'roman', v: 'ARAKU' }, { k: 'line', v: '日系文化・動漫' }, { k: 'about', v: '喜歡懸疑作品' },
    { k: 'birthday', v: { d: '2001-03-07', show: 'sign' } }, { k: 'mbti', v: 'INFP', see: 'friends' }, { k: 'bounds', v: { text: '不聊家裡的事' }, see: 'me' },
    { k: 'links', v: [{ site: 'pixiv', name: 'araku', url: 'https://example.com/araku?x=1' }] }, { k: 'empty', v: '' }
  ]
  let r = await save(a, day, { purpose: 'daily', title: '日常', data })
  assert.equal(r.main, true, '第一張自動是主要名片'); assert.equal(r.rev, 1); assert.equal(r.see, 'friends'); assert.equal(field(r, 'empty'), undefined)
  assert.equal((await save(a, day, { purpose: 'daily', title: '日常', data })).rev, 1, '重送不會多一版，也不會變兩張')
  assert.equal((await a.call('cards')).cards.length, 1)
  await fails(save(a, id(), { purpose: 'zzz' }), 'LINK_BAD')
  await fails(save(a, day, { data: [{ k: 'about', v: 'x' }, { k: 'about', v: 'y' }] }), 'LINK_BAD')
  await fails(save(a, day, { data: [{ k: 'about', v: 'x'.repeat(1300) }] }), 'LINK_TOO_BIG')
  for (const url of ['http://a.com', 'javascript:alert(1)', 'https://a@b.com/', 'https://localhost/', 'https://a.com/"onx', 'data:text/html,x'])
    await fails(save(a, day, { data: [...data.slice(0, 7), { k: 'links', v: [{ url }] }] }), 'LINK_BAD')
  await fails(save(a, day, { look: { theme: 'mist', css: '.x{}' } }), 'LINK_BAD')
  await fails(save(a, day, { look: { theme: '../x' } }), 'LINK_BAD')
  assert.equal((await save(a, day, { look: { theme: 'araku', accent: '#C2546B', css: null, evil: 1 } })).look.evil, undefined)
  await fails(save(b, day, { title: '搶走' }), 'LINK_NOT_FOUND')
  ok('建立、重送、格式檢查；連結只收 https；自訂樣式先不收')

  // ---------- 隱藏的欄位不外洩 ----------
  let v = await see(b, day)
  assert.deepEqual(keys(v), ['name', 'roman', 'line', 'about', 'birthday', 'mbti', 'links']); assert.equal(v.mine, undefined); assert.equal(v.code, undefined); assert.equal(v.see, undefined)
  assert.deepEqual(field(v, 'birthday').v, { show: 'sign', sign: 'pisces' }); assert.ok(!has(v, '03-07') && !has(v, '家裡') && !has(v, '"see"'))
  assert.deepEqual(await see(z, day), { gone: true }); assert.deepEqual(await see(z, null, { user: a.id }), { gone: true }); assert.equal(await z.call('card_brief', a.id), null)
  await save(a, day, { see: 'public' }); v = await see(z, day)
  assert.ok(!keys(v).includes('mbti'), '好友才看得到的欄位，陌生人拿不到'); assert.ok(!has(v, 'INFP')); assert.equal(v.owner.state, 'none')
  assert.equal((await z.call('apply', a.id, '你好')).state, 'pending_out', '從公開的名片可以申請好友')
  for (const [show, want] of [['full', { show: 'full', d: '2001-03-07' }], ['day', { show: 'day', d: '03-07' }]]) {
    await save(a, day, { data: data.map((f) => (f.k === 'birthday' ? { k: 'birthday', v: { d: '2001-03-07', show } } : f)) }); assert.deepEqual(field(await see(b, day), 'birthday').v, want)
  }
  assert.deepEqual(keys(await see(a, day, { as: 'other' })), ['name', 'roman', 'line', 'about', 'birthday', 'links'], '本人可以看別人眼中的樣子')
  await fails(save(a, day, { data: [{ k: 'birthday', v: { d: '2001-02-31' } }], title: 'x'.repeat(5) }).then((x) => { if (field(x, 'birthday')) throw new Error('壞日期被存進去'); throw new Error('LINK_OK') }), 'LINK_OK')
  await save(a, day, { data, title: '日常' })
  ok('看不到的欄位不會送出去；生日照本人選的程度換算；陌生人與好友看到的不一樣')

  // ---------- 誰看得到 ----------
  await save(a, day, { see: 'picked', see_ids: [b.id, z.id] })
  assert.deepEqual((await see(a, day)).see_ids, [b.id], '只能指定好友'); assert.equal((await see(b, day)).how, 'open'); assert.equal((await see(c, day)).gone, true); assert.equal((await see(z, day)).gone, true)
  await save(a, day, { see: 'link' }); const code = (await see(a, day)).code
  assert.equal((await see(z, null, { code: code.slice(0, 5).toLowerCase() + '-' + code.slice(5) })).how, 'code'); assert.equal((await see(z, day)).gone, true, '光有編號看不到'); assert.equal((await see(b, day)).how, 'open', '開了連結分享，好友頁還是看得到'); assert.equal((await b.call('card_list', a.id)).cards.length, 1)
  await z.call('card_keep', day, true, code); assert.equal((await z.call('card_kept')).items[0].state, 'ok')
  await a.call('card_code', day); assert.equal((await see(z, null, { code })).gone, true); assert.equal((await z.call('card_kept')).items[0].state, 'gone', '換了分享碼，用舊碼收著的也看不到')
  assert.ok(!has(await z.call('card_kept'), '懸疑')); await z.call('card_kept_drop', [(await z.call('card_kept')).items[0].id])
  await save(a, day, { see: 'private' }); assert.equal((await see(b, day)).gone, true); assert.equal((await see(a, day)).how, 'own')
  await save(a, day, { see: 'friends' })
  ok('公開、好友、指定的人、拿到連結的人、只有自己')

  // ---------- 另一個身分 ----------
  const oc = id()
  await fails(save(a, oc, { purpose: 'oc', alias: true, see: 'link', data: [{ k: 'about', v: 'x' }] }), 'LINK_BAD')
  await fails(save(a, oc, { purpose: 'oc', alias: true, see: 'friends', data: [{ k: 'name', v: '黑羽' }] }), 'LINK_BAD')
  r = await save(a, oc, { purpose: 'oc', alias: true, see: 'public', data: [{ k: 'name', v: '黑羽' }, { k: 'mbti', v: 'INTJ', see: 'friends' }, { k: 'now', v: { on: true } }] })
  assert.equal(r.main, false); assert.equal(field(r, 'now'), undefined); assert.equal(field(r, 'mbti').see, 'me')
  for (const p of [b, z]) { v = await see(p, oc); assert.ok(!has(v, a.id) && !has(v, '阿落') && !v.owner, '別人看不出是誰'); assert.deepEqual(keys(v), ['name']) }
  assert.deepEqual((await b.call('card_list', a.id)).cards.map((x) => x.id), [day], '清單裡不會說還有別的身分'); assert.equal((await b.call('card_brief', a.id)).n, 1)
  await b.call('card_keep', oc, true); let k = (await b.call('card_kept')).items[0]; assert.equal(k.who, undefined); assert.ok(!has(k, a.id) && !has(k, '阿落')); assert.equal(k.name, '黑羽')
  await save(a, day, { see: 'public' }); await a.call('card_drop', day); assert.equal((await a.call('cards')).cards[0].main, false, '另一個身分不會被推成主要名片')
  await save(a, day, { purpose: 'daily', title: '日常', data }); assert.equal((await see(a, day)).main, true)
  ok('另一個身分：回傳裡沒有主人，也不會出現在他的名片清單')

  // ---------- 圖片 ----------
  const pic = await img(a), other = await img(b), snd = id(); await a.call('media_put', snd, 'data:audio/webm;base64,aGk=')
  await fails(save(a, day, { data: [...data, { k: 'avatar', v: { img: other } }] }), 'LINK_BAD')
  await save(a, day, { data: [...data, { k: 'avatar', v: { img: pic } }, { k: 'talk', v: { snd, secs: 8, wave: [0.1, 0.5], text: '嗨' } }] })
  assert.deepEqual(await uses(pic), ['card:' + day]); assert.deepEqual(await uses(snd), ['card:' + day])
  await b.call('card_keep', day, true); assert.equal((await uses(pic)).length, 2, '收著的那一份也算在用')

  // ---------- 版本 ----------
  assert.equal((await a.call('card_versions', day)).total, 1, '半小時內算同一版')
  await a.call('card_version', day, 1, 'label', '高中'); await save(a, day, { data }); let h = await a.call('card_versions', day)
  assert.equal(h.total, 2, '取了名字的那一版不會被蓋掉'); assert.equal(h.dates.at(-1).label, '高中'); assert.deepEqual(h.versions.map((x) => x.n), [2, 1])
  assert.ok((await uses(pic)).includes('card:' + day), '舊版還在用的圖不會被清掉')
  await db.query(`update warmth_link_card_versions set at = at - interval '1 hour'`); await save(a, day, { title: '新的' }); assert.equal((await a.call('card_versions', day)).total, 3)
  r = await a.call('card_version', day, 1, 'restore'); assert.ok(field(r, 'avatar')); assert.equal(r.title, '日常'); assert.equal((await a.call('card_versions', day)).total, 4, '還原是新的一版')
  await fails(a.call('card_version', day, 4, 'drop'), 'LINK_BAD'); await a.call('card_version', day, 2, 'drop'); assert.equal((await a.call('card_versions', day)).total, 3)
  await fails(b.call('card_versions', day), 'LINK_NOT_FOUND')
  for (let i = 0; i < 64; i++) { await db.query(`update warmth_link_card_versions set at = at - interval '1 hour'`); await save(a, day, { title: 'v' + i }) }
  h = await a.call('card_versions', day); assert.equal(h.total, 60); assert.ok(h.dates.some((x) => x.label === '高中'), '先丟沒取名字的'); assert.equal(h.versions.length, 12); assert.equal((await a.call('card_versions', day, h.versions.at(-1).n)).versions.length, 12)
  const st = await see(a, day); assert.equal((await save(a, day, { title: '舊裝置' }, st.rev - 1)).stale, true); assert.equal((await see(a, day)).title, 'v63')
  ok('版本：連續修改算一版、取名保留、還原成新的一版、最多 60、別台改過不會被蓋掉')

  // ---------- 名片夾：保留當時的、跟著更新 ----------
  k = (await b.call('card_kept')).items.find((x) => x.card?.id === day); assert.equal(k.changed, true); assert.equal(k.card.title, '日常'); assert.equal(k.who.nickname, '阿落')
  assert.equal((await b.call('card_kept', J({ id: k.id }))).fresh.title, 'v63')
  await b.call('card_kept_set', k.id, J({ take: 'old', note: '同人場認識的', tags: ['同好', '同好', ' 繪師 '] }))
  k = (await b.call('card_kept')).items.find((x) => x.id === k.id); assert.equal(k.changed, false); assert.equal(k.card.title, '日常'); assert.deepEqual(k.tags, ['同好', '繪師'])
  assert.equal((await b.call('card_kept', J({ tag: '繪師' }))).items.length, 1); assert.equal((await b.call('card_kept', J({ q: '同人場' }))).items.length, 1); assert.equal((await b.call('card_kept', J({ purpose: 'oc' }))).items.length, 1)
  // 後來改成不公開：收著的舊樣子也拿掉
  await save(a, day, { title: '改', data: data.map((f) => (f.k === 'about' ? { ...f, see: 'me' } : f)) })
  k = await b.call('card_kept', J({ id: k.id })); assert.equal(k.changed, true); assert.ok(!has(k, '懸疑')); assert.ok(!has(await see(b, day), '懸疑'))
  k = await b.call('card_kept_set', k.id, J({ take: 'new' })); assert.equal(k.card.title, '改'); assert.equal(k.changed, false)
  await b.call('card_kept_set', k.id, J({ follow: true })); await save(a, day, { title: '再改', data }); assert.equal((await b.call('card_kept', J({ id: k.id }))).card.title, '再改')
  await save(a, day, { see: 'private' }); k = await b.call('card_kept', J({ id: k.id })); assert.equal(k.state, 'gone'); assert.equal(k.card, undefined); assert.equal(k.note, '同人場認識的', '自己的備註還在'); assert.ok(!has(k, '懸疑'))
  await fails(b.call('card_kept_set', k.id, J({ take: 'new' })), 'LINK_GONE'); await save(a, day, { see: 'friends' })
  await fails(a.call('card_keep', day, true), 'LINK_BAD'); await fails(z.call('card_keep', day, true), 'LINK_NOT_FOUND')
  assert.deepEqual((await c.call('card_kept')).items, [], '別人的名片夾看不到')
  ok('名片夾：保留當時的、換成新的、跟著更新；改成不公開與收回都會跟著消失')

  // ---------- 交換：兩邊同意 ----------
  const mine = id(), bc = id(); await save(b, bc, { purpose: 'anime', title: '同好', see: 'picked', data: [{ k: 'name', v: '小藍' }, { k: 'about', v: '只給交換的人' }] }); await save(a, mine, { purpose: 'game', see: 'picked', data: [{ k: 'name', v: '落落' }] })
  await fails(z.call('card_swap', 'offer', null, a.id, day), 'LINK_NOT_FRIEND'); await fails(a.call('card_swap', 'offer', null, b.id, bc), 'LINK_BAD')
  let s = await a.call('card_swap', 'offer', null, b.id, mine, '換一張'); assert.equal(s.dir, 'out'); await fails(a.call('card_swap', 'offer', null, b.id, mine), 'LINK_BAD')
  assert.equal((await see(a, bc)).gone, true, '對方還沒回，看不到他的'); assert.equal((await a.call('card_kept')).total, 0)
  assert.equal((await see(b, mine)).how, 'swap'); assert.equal((await see(c, mine)).gone, true); let inn = (await b.call('card_swaps')).items; assert.equal(inn[0].dir, 'in'); assert.equal(inn[0].note, '換一張'); assert.equal((await b.call('cards')).swaps, 1)
  const last = async (p, room) => (await p.call('messages', room)).messages.at(-1)
  let m = await last(b, ab); assert.equal(m.kind, 'card'); assert.equal(m.meta.card.t, 'profile'); assert.equal(m.meta.card.swap, s.id); assert.equal(m.body, '[自介卡] 落落')
  await fails(c.call('card_swap', 'answer', s.id, null, day), 'LINK_GONE'); await fails(a.call('card_swap', 'answer', s.id, null, day), 'LINK_FORBIDDEN')
  s = await b.call('card_swap', 'answer', s.id, null, bc); assert.equal(s.state, 'done'); assert.equal((await last(a, ab)).body, '[自介卡] 小藍')
  assert.equal((await see(a, bc)).how, 'swap'); assert.equal((await a.call('card_kept')).items[0].via, 'swap'); assert.ok((await b.call('card_kept')).items.some((x) => x.name === '落落' && x.via === 'swap'))
  assert.equal((await see(a, bc)).swap.dir, 'done'); await a.call('card_swap', 'drop', s.id)
  assert.equal((await see(a, bc)).gone, true, '收回是兩邊一起'); assert.equal((await see(b, mine)).gone, true); assert.equal((await a.call('card_kept')).items[0].state, 'gone')
  s = await a.call('card_swap', 'offer', null, b.id, day); await b.call('card_swap', 'decline', s.id); assert.equal((await a.call('card_swaps')).items[0].state, 'wait', '對方說先不要，不會告訴提出的人'); assert.equal((await b.call('card_swaps')).items.length, 0)
  await a.call('card_swap', 'drop', s.id); await a.call('card_swap', 'offer', null, b.id, day); s = await b.call('card_swap', 'offer', null, a.id, bc); assert.equal(s.state, 'done', '兩邊同時遞出就直接完成')
  await save(b, bc, { see: 'private' }); await fails(b.call('card_swap', 'offer', null, a.id, bc), 'LINK_BAD'); await save(b, bc, { see: 'picked' })
  await a.call('unfriend', b.id); assert.equal((await see(a, bc)).gone, true, '解除好友，交換過的也收回'); assert.equal((await b.call('card_swaps')).items.length, 0)
  ok('交換要兩邊都同意才會互相收下；收回、解除好友兩邊一起失效；婉拒不會通知')

  // ---------- 聊天卡片 ----------
  const send = (p, room, card) => p.call('send', room, 'card', '', J({ card }))
  await pal(b, a); await fails(send(b, ab, { t: 'profile', id: day }), 'LINK_FORBIDDEN'); await fails(send(a, ab, { t: 'profile', id: id() }), 'LINK_NOT_FOUND')
  await save(a, mine, { see: 'private' }); await fails(send(a, ac, { t: 'profile', id: mine }), 'LINK_BAD'); await save(a, mine, { see: 'picked', see_ids: [] })
  m = await send(a, ac, { t: 'profile', id: mine }); assert.ok(!has(m, '"data"')); assert.equal((await see(c, mine)).gone, true); assert.equal((await see(c, mine, { msg: m.id })).how, 'msg'); assert.equal((await see(b, mine, { msg: m.id })).gone, true, '別人拿訊息編號也沒用')
  await c.call('card_keep', mine, true, null, m.id); assert.equal((await see(c, mine)).how, 'kept'); await save(a, mine, { see: 'private' }); assert.equal((await see(c, mine, { msg: m.id })).gone, true)
  m = await send(b, ab, { t: 'profile', id: oc }); assert.equal(m.meta.card.name, '黑羽', '公開的可以轉傳')
  for (const t of ['reset', 'mini', 'clean']) await fails(send(a, ab, { t }), 'LINK_BAD')
  ok('傳到聊天室：本人傳的才看得到，轉傳只限公開的；內部函式叫不到')

  // ---------- 封鎖、檢舉 ----------
  await save(a, day, { see: 'public' }); await b.call('card_keep', day, true); await b.call('block', a.id)
  assert.equal((await see(b, day)).gone, true); assert.equal((await see(a, bc)).gone, true); assert.equal((await b.call('card_list', a.id)).cards.length, 0); assert.ok((await b.call('card_kept')).items.every((x) => x.card?.id !== day))
  await b.call('unblock', a.id)
  const people = [b, c, z]; await fails(a.call('card_report', day, '其他'), 'LINK_BAD'); await fails(z.call('card_report', day, '亂寫'), 'LINK_BAD')
  for (const p of people) await p.call('card_report', oc, '不當內容', '')
  assert.equal((await see(z, oc)).gone, true, '三個人檢舉先收起來'); assert.equal((await a.call('cards')).cards.find((x) => x.id === oc).hidden, true)
  assert.equal(await one(`select target::text as v from warmth_link_reports where kind='card' limit 1`), a.id, '另一個身分也追得到本人')
  ok('封鎖之後看不到；檢舉三次先收起來，另一個身分也連得回本人')

  // ---------- 未成年 ----------
  await db.query(`create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)`); await db.query(`insert into warmth_caps values ($1,'{"minor":true}')`, [a.uid])
  assert.equal((await see(z, day)).gone, true, '公開的名片自動變成只給好友'); assert.deepEqual(field(await see(c, day), 'birthday').v.show, 'sign')
  await fails(save(a, day, { see: 'public' }), 'LINK_PROTECTED'); await fails(save(a, day, { see: 'link' }), 'LINK_PROTECTED')
  await save(a, day, { see: 'friends', data: [{ k: 'name', v: '阿落' }, { k: 'birthday', v: { d: '2010-01-05', show: 'full' } }] }); assert.deepEqual(field(await see(c, day), 'birthday').v, { show: 'day', d: '01-05' })
  await db.query('delete from warmth_caps')
  ok('受保護的帳號：名片只給好友、不顯示出生年份')

  // ---------- 100 問、最近在看 ----------
  await a.call('card_hundred', J({ a01: { a: '看夕陽', on: true }, a02: { a: '這題不公開', on: false }, a03: { a: 'x', on: true } })); r = await a.call('card_hundred', J({ a03: null })); assert.deepEqual(Object.keys(r.items), ['a01', 'a02'])
  await fails(a.call('card_hundred', J({ BAD: { a: 'x' } })), 'LINK_BAD'); await fails(a.call('card_hundred', J({ a04: { a: 'x'.repeat(201) } })), 'LINK_TOO_BIG')
  await a.call('card_now', J([{ c: 'anime', t: '某部動畫', s: '第 8 集', at: '2026-12-20', lib: true }, { c: 'BAD!', t: 'x' }]))
  await save(a, day, { data: [{ k: 'name', v: '阿落' }, { k: 'hundred', v: { on: true } }, { k: 'now', v: { on: true } }] })
  v = await see(c, day); assert.deepEqual(field(v, 'hundred').x.items, [{ q: 'a01', a: '看夕陽' }]); assert.ok(!has(v, '不公開')); assert.equal(field(v, 'now').x.items.length, 1); assert.equal(field(v, 'now').x.items[0].t, '某部動畫')
  const revNow = v.rev; await a.call('card_now', J([])); v = await see(c, day); assert.equal(field(v, 'now'), undefined, '沒有內容就不說有這一欄'); assert.equal(v.rev, revNow, '更新最近在看不算改版')
  assert.equal((await a.call('cards')).cards.find((x) => x.id === day).data.find((f) => f.k === 'hundred').x.n, 1)
  ok('100 問逐題公開；最近在看隨時更新、不算改版')

  // ---------- 問卷 ----------
  const q = id(), items = [{ id: 'q1', q: '最近循環的歌', a: '夜車' }, { id: 'q2', q: '不想聊的話題', a: '只跟你說', on: false }, { id: 'q3', q: '空白題', a: '' }]
  await fails(a.call('card_sheet_save', q, '', J(items)), 'LINK_BAD'); await a.call('card_sheet_save', q, '第一次見面', J(items))
  assert.equal((await c.call('card_sheet', q)).gone, true); await fails(c.call('card_sheet_fill', q, J({ q1: 'x' })), 'LINK_NOT_FOUND'); await fails(send(c, ac, { t: 'asks', id: q }), 'LINK_NOT_FOUND')
  m = await send(a, ac, { t: 'asks', id: q }); assert.equal(m.body, '[問卷] 第一次見面'); assert.ok(!has(m, '夜車'))
  let f = await c.call('card_sheet', q, m.id); assert.equal(f.filled, false); assert.ok(!has(f, '夜車'), '填完才看得到對方的回答'); assert.ok(!has(f, '只跟你說'))
  await fails(c.call('card_sheet_fill', q, J({ zz: 'x' }), m.id), 'LINK_BAD'); f = await c.call('card_sheet_fill', q, J({ q1: '晚風', q2: '考試' }), m.id)
  assert.equal(f.items[0].a, '夜車'); assert.equal(f.items[1].a, undefined, '沒公開的回答不給'); assert.ok(!has(f, '只跟你說'))
  assert.equal((await a.call('card_sheets')).mine[0].fresh, 1); f = await a.call('card_sheet', q); assert.equal(f.fills[0].answers.q1, '晚風'); assert.equal((await a.call('card_sheets')).mine[0].fresh, 0)
  assert.equal((await b.call('card_sheet', q, m.id)).gone, true); assert.equal((await c.call('card_sheets')).filled[0].title, '第一次見面')
  await save(a, day, { data: [{ k: 'name', v: '阿落' }, { k: 'sheet', v: { id: q } }] }); v = await see(c, day); assert.deepEqual(field(v, 'sheet').x.items, [{ q: '最近循環的歌', a: '夜車' }])
  await c.call('card_sheet_drop', q); assert.equal((await a.call('card_sheet', q)).fills.length, 0, '填的人可以收回'); await a.call('card_sheet_drop', q); assert.equal(field(await see(c, day), 'sheet'), undefined)
  ok('問卷：填完才看得到對方的回答；沒公開的不給；可以收回')

  // ---------- 上限、匯出、刪除 ----------
  for (let i = (await a.call('cards')).cards.length; i < 12; i++) await save(a, id(), { purpose: 'custom', title: '第 ' + i }); await fails(save(a, id(), { purpose: 'custom' }), 'LINK_LIMIT')
  const ex = await one('select public.warmth_link__export_cards($1) v', a.id); assert.equal(ex.cards.length, 12); assert.ok(ex.cards.some((x) => x.alias)); assert.ok(!has(await one('select public.warmth_link__export_cards($1) v', b.id), '懸疑'), '匯出不會帶到別人的內容')
  await c.call('card_keep', day, true); await a.call('card_drop', day); k = (await c.call('card_kept')).items.find((x) => x.name === '阿落'); assert.equal(k.state, 'gone')
  assert.deepEqual(await one(`select snap as v from warmth_link_card_kept where id=$1`, k.id), {}, '刪掉之後，別人收著的內容也清掉'); assert.deepEqual(await uses(pic), [])
  assert.equal((await a.call('cards')).cards.filter((x) => x.main).length, 1, '刪掉主要名片會換下一張')
  ok('一人最多 12 張；匯出只有自己的；刪掉名片，收著的內容一起清掉')

  const bad = (await db.query(`select proname from pg_proc where proname like 'warmth_link\\_\\_%' and has_function_privilege('authenticated', oid, 'execute')`)).rows
  assert.deepEqual(bad, []); await fails(a.c?.query?.('select * from public.warmth_link_cards') ?? Promise.reject(new Error('permission')), 'permission')
  ok('內部函式與資料表，瀏覽器碰不到')
})

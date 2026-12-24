// 虛擬禮物的伺服器：真的 PostgreSQL、真的虹幣帳本（20261202 → 20270107）。
// 重點是錢：連點兩下、餘額不夠、每日上限、竄改價錢、重送換內容、約好的時間到了卻送不到、退款剛好一次。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270323_warmth_link_gifts.sql', async ({ db, person, session, load }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await load(); await load()
  const rows = async (sql, ...v) => (await db.query(sql, v)).rows, val = async (sql, ...v) => Object.values((await rows(sql, ...v))[0] || { v: null })[0]
  const fails = (p, code, what) => assert.rejects(p, (e) => { assert.ok(e.message.startsWith(code), `要 ${code}，拿到：${e.message}`); return true }, what || code)
  /** 照名字帶參數，跟瀏覽器走 PostgREST 一樣 */
  const named = (c) => async (fn, args = {}) => { const k = Object.keys(args); return (await c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
  const make = async (name) => { const p = await person(name), s = await session(p); return { ...p, name, rpc: named(s.c), second: async () => named((await session(p)).c) } }
  const befriend = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => (r.from?.id || r.from_id || r.id) && true); return (await y.call('respond', q.id, true)).room }
  /** 送一份。o 可以改任何一個參數 */
  const pack = (o = {}) => ({ p_room: null, p_to: null, p_gift: 'coffee', p_note: '早安', p_wrap: 'kraft-twine', p_at: null, p_client: id(), ...o })
  const soon = (min = 60) => new Date(Date.now() + min * 60000).toISOString()

  const a = await make('Haru'), b = await make('藍瀨'), c = await make('旅人'), z = await make('路人')
  const ab = await befriend(a, b), ac = await befriend(a, c), bc = await befriend(b, c)

  // ---------- 還沒有虹幣的環境 ----------
  await fails(a.rpc('gift_send', pack({ p_to: b.id })), 'LINK_COINS')
  assert.equal((await a.rpc('gift_shop', { p_to: b.id })).purse, undefined, '沒有錢包就不要亂寫 0')
  assert.deepEqual([(await a.rpc('gift_shop', { p_to: b.id })).to, (await a.rpc('gift_shop', { p_to: z.id })).to, (await a.rpc('gift_shop')).to], [{ id: b.id, name: '藍瀨' }, undefined, undefined], '只有好友才告訴我名字')
  const birth = async (p) => (await p.rpc('gift_shop', { p_to: c.id })).birth
  await c.rpc('home_set', { p_patch: { who: 'friends', facts: [{ k: 'birth', v: '03-07' }] } }); assert.deepEqual([await birth(a), await birth(z)], ['03-07', undefined], '生日從主頁來，好友才看得到'); await c.rpc('home_set', { p_patch: { who: 'me' } }); assert.equal(await birth(a), undefined, '主頁不給我看，生日就不說'); await c.rpc('home_set', { p_patch: { who: 'friends' } })
  const first = await a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'orange', p_note: '路上買的' }))
  assert.deepEqual([first.gift.state, first.message.kind, first.message.room], ['sent', 'card', ab])
  ok('沒有虹幣的環境：付費的擋下來，免費的照樣送得出去')

  for (const f of ['20261202_warmth_billing', '20261207_warmth_tasks', '20261213_warmth_chat_quota', '20261228_warmth_daily_coins', '20270107_warmth_voice_reservations']) await db.query(await readFile(new URL(`../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8'))
  await load()
  const purse = async (p) => Number(await val('select coins from warmth_wallets where user_id=$1', p.uid) ?? 0)
  const setPurse = (p, coins, bonus = 0) => db.query('insert into warmth_wallets(user_id, coins, bonus) values ($1,$2,$3) on conflict (user_id) do update set coins=$2, bonus=$3, daily=0, daily_day=null', [p.uid, coins, bonus])
  const book = (p) => rows("select amount::int, kind, ref, note from warmth_coin_tx where user_id=$1 and ref like 'gift:%' order by id", p.uid)
  const count = (sql, ...v) => val('select count(*)::int from ' + sql, ...v)
  await setPurse(a, 1000); await setPurse(b, 1000); await setPurse(c, 1000)

  // ---------- 價錢 ----------
  await fails(a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'pen', p_price: 1 })), 'LINK_PRICE')
  await fails(a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'pen', p_price: 0 })), 'LINK_PRICE')
  await fails(a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'nothing' })), 'LINK_NOT_FOUND')
  assert.equal(await purse(a), 1000)
  const pen = pack({ p_to: b.id, p_gift: 'pen', p_note: '寫信給我', p_wrap: 'night-cream', p_price: 180 }), sent = await a.rpc('gift_send', pen)
  assert.deepEqual([await purse(a), sent.purse.coins, sent.gift.price], [820, 820, 180])
  assert.deepEqual(await book(a), [{ amount: -180, kind: 'spend', ref: 'gift:' + pen.p_client, note: '送出禮物：鋼筆' }])
  ok('價錢只看型錄：竄改的一毛都不扣，對的扣剛好，帳上寫得清楚')

  // ---------- 沒拆以前問不出是什麼 ----------
  const g = sent.gift.id, sealed = [await b.rpc('gift', { p_id: g }), await b.rpc('gifts'), await b.rpc('gift_cards', { p_ids: [g] }), await b.rpc('messages', { p_room: ab })]
  for (const x of sealed) assert.ok(!/鋼筆|"pen"|寫信給我|"price"/.test(JSON.stringify(x)), '拆開以前就露出來了：' + JSON.stringify(x).slice(0, 300))
  assert.deepEqual([sent.message.meta.card.wrap, sent.message.meta.card.to, sent.message.meta.silent, sent.message.body], ['night-cream', b.id, undefined, '[禮物] 給 藍瀨'])
  assert.equal(sealed[1].sealed.length, 2, '禮物櫃裡看得到兩包還沒拆的')
  await fails(z.rpc('gift', { p_id: g }), 'LINK_NOT_FOUND'); await fails(c.rpc('gift', { p_id: g }), 'LINK_NOT_FOUND'); await fails(c.rpc('gift_open', { p_id: g }), 'LINK_NOT_FOUND'); await fails(a.rpc('gift_open', { p_id: g }), 'LINK_FORBIDDEN')
  assert.deepEqual((await z.rpc('gift_cards', { p_ids: [g] })).gifts, [])
  ok('沒拆以前，收的人和其他人都問不出裡面是什麼；只有本人能拆')

  // ---------- 重送、換內容、連點兩下 ----------
  const again = await a.rpc('gift_send', pen)
  assert.deepEqual([again.gift.id, again.message.id, await purse(a)], [g, sent.message.id, 820])
  for (const o of [{ p_gift: 'camera' }, { p_note: '改一下' }, { p_wrap: 'kraft-navy' }, { p_to: c.id }, { p_room: ac }, { p_at: soon() }]) await fails(a.rpc('gift_send', { ...pen, p_price: null, ...o }), 'LINK_SENT')
  assert.equal(await purse(a), 820)
  const a2 = await a.second(), twice = pack({ p_to: b.id, p_gift: 'camera', p_note: '' })
  const [x1, x2] = await Promise.all([a.rpc('gift_send', twice), a2('gift_send', twice)])
  assert.deepEqual([x1.gift.id, x1.message.id, await purse(a)], [x2.gift.id, x2.message.id, 640])
  await setPurse(a, 200)
  const race = await Promise.allSettled([a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'globe' })), a2('gift_send', pack({ p_to: c.id, p_gift: 'globe' }))])
  assert.deepEqual([race.filter((r) => r.status === 'fulfilled').length, await purse(a)], [1, 20])
  assert.ok(race.find((r) => r.status === 'rejected').reason.message.startsWith('LINK_COINS'))
  ok('重送拿回同一份；換過內容就拒絕；兩台裝置同時送只扣一次、餘額不會變負的')

  // ---------- 不夠、上限 ----------
  const before = [await count('warmth_link_gifts'), await count('warmth_link_messages'), await count('warmth_coin_tx')], poor = pack({ p_to: b.id, p_gift: 'flowers' })
  await assert.rejects(a.rpc('gift_send', poor), (e) => /^LINK_COINS: 還差 40 虹幣/.test(e.message))
  assert.deepEqual([await count('warmth_link_gifts'), await count('warmth_link_messages'), await count('warmth_coin_tx')], before, '沒送成就什麼都不留')
  await setPurse(a, 1000); assert.equal((await a.rpc('gift_send', poor)).gift.state, 'sent', '補了虹幣用同一個編號再送一次就好')
  await db.query("insert into warmth_caps(user_id, caps) values ($1, '{\"day_rc\": 30}') on conflict (user_id) do update set caps = excluded.caps", [c.uid])
  await c.rpc('gift_send', pack({ p_to: b.id })); await fails(c.rpc('gift_send', pack({ p_to: b.id })), 'LINK_CAP'); assert.equal(await purse(c), 980)
  await db.query('delete from warmth_caps where user_id=$1', [c.uid])
  // 帳上扣過、禮物卻不見了：不能當成付過
  const ghost = pack({ p_to: b.id }); await a.rpc('gift_send', ghost); await db.query('delete from warmth_link_gifts where client=$1', [ghost.p_client])
  await fails(a.rpc('gift_send', ghost), 'LINK_BAD')
  ok('餘額不夠會說差多少、什麼都不留；本人設的每日上限算得到；扣過的編號不能再換一份')

  // ---------- 拆開 ----------
  const b2 = await b.second(), line = () => count("warmth_link_messages where room_id=$1 and kind='system' and meta ->> 'gift' = $2", ab, g)
  const opened = await Promise.all([b.rpc('gift_open', { p_id: g }), b2('gift_open', { p_id: g })])
  assert.deepEqual(opened.map((o) => [o.gift.kind, o.gift.name, o.gift.note]), [['pen', '鋼筆', '寫信給我'], ['pen', '鋼筆', '寫信給我']])
  assert.equal(await line(), 1, '同時拆兩次只說一次')
  assert.deepEqual(opened.map((o) => o.message?.body).filter(Boolean), ['藍瀨 拆開了 Haru 送的鋼筆'], '那一行跟著拆開的那一次回去，另一次沒有')
  const card = (await val('select meta from warmth_link_messages where id=$1', sent.message.id)).card
  assert.deepEqual([card.kind, card.name, !!card.open, 'note' in card], ['pen', '鋼筆', true, false], '拆開之後卡片上才寫是什麼，字條不寫')
  assert.equal(await val("select body from warmth_link_messages where kind='system' and meta ->> 'gift' = $1", g), '藍瀨 拆開了 Haru 送的鋼筆')
  const mine = await a.rpc('gift_mine'); assert.ok(mine.items.find((x) => x.id === g).open, '送的人看得到拆開了')
  ok('拆開：只有一次，送的人知道，卡片這時候才寫是什麼')

  // ---------- 道謝 ----------
  await fails(b.rpc('gift_thank', { p_id: first.gift.id, p_text: '謝謝' }), 'LINK_BAD'); await fails(a.rpc('gift_thank', { p_id: g, p_text: '謝謝' }), 'LINK_FORBIDDEN'); await fails(b.rpc('gift_thank', { p_id: g, p_text: '  ' }), 'LINK_BAD'); await fails(b.rpc('gift_thank', { p_id: g, p_text: '謝'.repeat(61) }), 'LINK_TOO_BIG')
  const ty = await Promise.all([b.rpc('gift_thank', { p_id: g, p_text: '今天就寫' }), b2('gift_thank', { p_id: g, p_text: '今天就寫' })])
  assert.equal(await count("warmth_link_messages where client_id = $1", 'thanks-' + g), 1)
  const said = (await rows('select body, reply_to, sender_id from warmth_link_messages where client_id=$1', 'thanks-' + g))[0]
  assert.deepEqual([said.body, Number(said.reply_to), said.sender_id], ['今天就寫', sent.message.id, b.id])
  assert.ok(ty.some((x) => x.message) && ty.every((x) => x.gift.thanks === '今天就寫'))
  assert.equal((await a.rpc('gift', { p_id: g })).gift.thanks, '今天就寫')
  ok('道謝：引用那張卡片傳回聊天室，一份一次，送的人看得到')

  // ---------- 收回 ----------
  let was = await purse(a); const oops = await a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'record' })); assert.equal(await purse(a), was - 60)
  const both = await Promise.allSettled([a.rpc('recall', { p_id: oops.message.id }), a2('recall', { p_id: oops.message.id })])
  assert.ok(both.some((r) => r.status === 'fulfilled')); assert.equal(await purse(a), was)
  await fails(b.rpc('gift_open', { p_id: oops.gift.id }), 'LINK_NOT_FOUND')
  await a.rpc('gift_cancel', { p_id: oops.gift.id }); assert.equal(await purse(a), was, '已經退過就不會再退')
  const seen = await a.rpc('gift_send', pack({ p_to: b.id })); await b.rpc('gift_open', { p_id: seen.gift.id })
  await fails(a.rpc('recall', { p_id: seen.message.id }), 'LINK_TOO_LATE'); assert.equal(await val('select recalled_at from warmth_link_messages where id=$1', seen.message.id), null)
  // 一邊拆、一邊收回：只會有一種結果
  for (let i = 0; i < 6; i++) {
    was = await purse(a); const m = await a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'candle' })), r = await Promise.allSettled([b.rpc('gift_open', { p_id: m.gift.id }), a.rpc('recall', { p_id: m.message.id })])
    assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1, r.map((x) => x.reason?.message).join(' / ')); assert.equal(await purse(a), r[0].status === 'fulfilled' ? was - 20 : was)
  }
  ok('兩分鐘內收回：還沒拆就退一次；拆開了收不回；同時拆和收回只會成一邊')

  // ---------- 約好時間 ----------
  was = await purse(a); const plan = pack({ p_to: b.id, p_gift: 'cake', p_note: '生日快樂', p_at: soon() }), later = await a.rpc('gift_send', plan)
  assert.deepEqual([later.gift.state, later.message, await purse(a)], ['wait', null, was - 20])
  assert.equal((await a.rpc('gift_send', plan)).gift.id, later.gift.id, '約好的重送也是同一份')
  assert.ok(!JSON.stringify(await b.rpc('gifts')).includes(later.gift.id)); await fails(b.rpc('gift', { p_id: later.gift.id }), 'LINK_NOT_FOUND'); await fails(b.rpc('gift_open', { p_id: later.gift.id }), 'LINK_NOT_FOUND')
  assert.equal(await val('select warmth_link__gifts_due()'), 0, '時間還沒到')
  const due = (g2) => db.query("update warmth_link_gifts set due = now() - interval '1 second' where id=$1", [g2]), state = async (g2) => (await rows('select state, why, refunded from warmth_link_gifts where id=$1', g2))[0]
  await due(later.gift.id)
  const w1 = await db.query('select 1'), k1 = (await session(z)).c, k2 = (await session(z)).c; void w1; await k1.query('reset role'); await k2.query('reset role')
  const runs = await Promise.all([k1.query('select warmth_link__gifts_due() n'), k2.query('select warmth_link__gifts_due() n')])
  assert.equal(runs.reduce((n, r) => n + r.rows[0].n, 0), 1, '兩個排程同時跑也只送一次')
  assert.equal(await count("warmth_link_messages where client_id=$1", 'gift-' + plan.p_client), 1); assert.equal((await state(later.gift.id)).state, 'sent'); assert.equal(await purse(a), was - 20)
  await fails(a.rpc('gift_cancel', { p_id: later.gift.id }), 'LINK_TOO_LATE')
  await fails(a.rpc('gift_send', pack({ p_to: b.id, p_at: new Date(Date.now() - 60000).toISOString() })), 'LINK_BAD'); await fails(a.rpc('gift_send', pack({ p_to: b.id, p_at: soon(60 * 24 * 500) })), 'LINK_BAD')
  was = await purse(a); const nah = await a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'teapot', p_at: soon() }))
  await Promise.all([a.rpc('gift_cancel', { p_id: nah.gift.id }), a2('gift_cancel', { p_id: nah.gift.id })]); assert.equal(await purse(a), was); assert.deepEqual(await state(nah.gift.id), { state: 'back', why: 'cancel', refunded: 60 })
  await due(nah.gift.id); assert.equal(await val('select warmth_link__gifts_due()'), 0); assert.equal(await purse(a), was)
  // 取消和送達同時發生：只會有一種結果
  for (let i = 0; i < 6; i++) {
    was = await purse(a); const m = await a.rpc('gift_send', pack({ p_to: c.id, p_at: soon() })); await due(m.gift.id)
    await Promise.allSettled([a.rpc('gift_cancel', { p_id: m.gift.id }), k1.query('select warmth_link__gifts_due()')]); await db.query('select warmth_link__gifts_due()')
    const s = await state(m.gift.id); assert.equal(await purse(a), s.state === 'back' ? was : was - 20); assert.equal(await count('warmth_link_messages where client_id=(select $2 || client from warmth_link_gifts where id=$1)', m.gift.id, 'gift-'), s.state === 'sent' ? 1 : 0)
  }
  // 退的是當天簽到送的虹幣，過了那天就作廢：如實記下來
  await setPurse(a, 0); await db.query("update warmth_wallets set coins=20, bonus=20, daily=20, daily_day=(now() at time zone 'Asia/Taipei')::date where user_id=$1", [a.uid])
  const daily = await a.rpc('gift_send', pack({ p_to: b.id, p_at: soon() })); await db.query("update warmth_coin_tx set created_at = created_at - interval '1 day' where ref=$1", ['gift:' + (await val('select client from warmth_link_gifts where id=$1', daily.gift.id))])
  const gone = await a.rpc('gift_cancel', { p_id: daily.gift.id }); assert.deepEqual([gone.gift.state, gone.gift.refunded, await purse(a)], ['back', 0, 0])
  await setPurse(a, 2000)
  ok('約好時間：先扣、到了才送、只送一次；取消剛好退一次；過期的簽到虹幣如實寫沒有退')

  // ---------- 約好了卻送不到 ----------
  const d = await make('小滿'), e = await make('阿存'), f = await make('森'); await befriend(a, d); await befriend(a, e); await befriend(a, f)
  const group = (await a.rpc('group_create', { p_name: '讀書會', p_friends: [b.id, d.id, f.id] }).catch(async () => a.call('group_create', '讀書會', [b.id, d.id, f.id]))), gid = group.id || group.room || group
  const start = await purse(a), wait = {}
  for (const [k, o] of Object.entries({ blocked: { p_to: d.id }, unfriend: { p_to: e.id }, left: { p_room: gid, p_to: f.id }, fine: { p_to: b.id, p_gift: 'cocoa' } })) wait[k] = (await a.rpc('gift_send', pack({ ...o, p_at: soon() }))).gift.id
  const x = await make('要走的人'); await befriend(a, x); wait.deleted = (await a.rpc('gift_send', pack({ p_to: x.id, p_at: soon() }))).gift.id
  assert.equal(await purse(a), start - 100)
  await d.rpc('block', { p_user: a.id }); await e.rpc('unfriend', { p_friend: a.id }); await f.rpc('group_leave', { p_room: gid }).catch(() => db.query('delete from warmth_link_members where room_id=$1 and user_id=$2', [gid, f.id])); await db.query('delete from auth.users where id=$1', [x.uid])
  await db.query('delete from warmth_link_profiles where user_id=$1', [x.uid])
  await db.query("update warmth_link_gifts set due = now() - interval '1 second' where id = any($1)", [Object.values(wait)])
  assert.equal(await val('select warmth_link__gifts_due()'), 5); assert.equal(await val('select warmth_link__gifts_due()'), 0)
  for (const [k, g2] of Object.entries(wait)) assert.deepEqual([(await state(g2)).state, (await state(g2)).refunded], k === 'fine' ? ['sent', null] : ['back', 20], k)
  assert.equal(await purse(a), start - 20, '四份退回、一份送到')
  assert.equal(await count("warmth_coin_tx where user_id=$1 and kind='refund' and ref = any(select 'gift:' || client from warmth_link_gifts where id = any($2))", a.uid, Object.values(wait)), 4)
  const back = (await a.rpc('gift_mine')).items.find((i) => i.id === wait.blocked); assert.deepEqual([back.why, back.refunded, /block/.test(JSON.stringify(back))], ['lost', 20, false], '不說是被封鎖')
  // 送的人先走了：不送，也沒有錢包可以退，不會一直卡著
  const y = await make('先離開的'); await befriend(y, b); await setPurse(y, 100); const left = (await y.rpc('gift_send', pack({ p_to: b.id, p_at: soon() }))).gift.id
  await db.query('delete from warmth_wallets where user_id=$1', [y.uid]); await db.query('delete from warmth_link_profiles where id=$1', [y.id]); await due(left); await db.query('select warmth_link__gifts_due()'); assert.equal((await state(left)).state, 'back')
  ok('約好了卻送不到：封鎖、刪好友、退群、帳號註銷，都不送、剛好退一次，也不透露原因')

  // ---------- 一天一份免費的、送給誰 ----------
  const calm = () => db.query('delete from warmth_link_rate')
  await fails((async () => { for (let i = 0; i < 31; i++) await a.rpc('gift_cancel', { p_id: (await a.rpc('gift_send', pack({ p_to: b.id, p_at: soon() }))).gift.id }) })(), 'LINK_RATE'); await calm()
  await fails(a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'shell' })), 'LINK_LIMIT')
  const free = await a.rpc('gift_send', pack({ p_to: c.id, p_gift: 'shell' })); await fails(a.rpc('gift_send', pack({ p_to: c.id, p_gift: 'candy' })), 'LINK_LIMIT'); assert.equal((await a.rpc('gift_shop', { p_to: c.id })).free, false)
  await a.rpc('recall', { p_id: free.message.id }); assert.equal((await a.rpc('gift_send', pack({ p_to: c.id, p_gift: 'candy' }))).gift.price, 0, '收回的不算')
  await fails(z.rpc('gift_send', pack({ p_to: b.id, p_gift: 'shell' })), 'LINK_NOT_FRIEND'); await fails(z.rpc('gift_send', pack({ p_room: ab, p_to: b.id, p_gift: 'shell' })), 'LINK_FORBIDDEN'); await fails(a.rpc('gift_send', pack({ p_to: d.id, p_gift: 'shell' })), 'LINK_')
  await fails(a.rpc('gift_send', pack({ p_to: a.id, p_gift: 'shell' })), 'LINK_'); await fails(a.rpc('gift_send', pack({ p_room: gid, p_gift: 'shell' })), 'LINK_BAD'); await fails(a.rpc('gift_send', pack({ p_room: gid, p_to: c.id, p_gift: 'shell' })), 'LINK_BAD'); await fails(a.rpc('gift_send', pack({ p_room: ab, p_to: c.id, p_gift: 'shell' })), 'LINK_BAD')
  await fails(a.rpc('gift_send', pack({ p_to: b.id, p_wrap: 'gold-gold' })), 'LINK_BAD'); await fails(a.rpc('gift_send', pack({ p_to: b.id, p_note: '長'.repeat(121) })), 'LINK_TOO_BIG'); await fails(a.rpc('gift_send', { ...pack({ p_to: b.id }), p_client: null }), 'LINK_BAD')
  await db.query("update warmth_link_gift_kinds set since = to_char(now() + interval '20 days', 'MM-DD'), until = to_char(now() + interval '30 days', 'MM-DD') where id = 'melon'"); await fails(a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'melon' })), 'LINK_NOT_FOUND')
  assert.ok(!(await a.rpc('gift_shop')).kinds.some((k) => k.id === 'melon'))
  await db.query("update warmth_link_gift_kinds set tier = 1, price = 20, since = to_char(now() - interval '20 days', 'MM-DD'), until = to_char(now() + interval '20 days', 'MM-DD') where id = 'melon'"); assert.equal((await a.rpc('gift_send', pack({ p_to: b.id, p_gift: 'melon' }))).gift.kind, 'melon'); assert.ok((await a.rpc('gift_shop')).kinds.some((k) => k.id === 'melon' && k.until), '跨年的季節也算得對')
  await load()
  ok('一個朋友一天一份免費的；陌生人、不在群裡的、自己都不行；過季的買不到')

  // ---------- 群裡送一個人 ----------
  await calm()
  const inGroup = await a.rpc('gift_send', pack({ p_room: gid, p_to: b.id, p_gift: 'novel', p_note: '只給你看' }))
  const other = await make('同群的人'); await befriend(a, other); await db.query('insert into warmth_link_members(room_id, user_id) values ($1,$2)', [gid, other.id])
  let peek = (await other.rpc('gift_cards', { p_ids: [inGroup.gift.id] })).gifts[0]; assert.deepEqual([peek.side, peek.kind, peek.to.name, peek.from.name], ['see', undefined, '藍瀨', 'Haru']); await fails(other.rpc('gift_open', { p_id: inGroup.gift.id }), 'LINK_')
  await b.rpc('gift_open', { p_id: inGroup.gift.id }); peek = (await other.rpc('gift_cards', { p_ids: [inGroup.gift.id] })).gifts[0]
  assert.deepEqual([peek.kind, 'note' in peek, 'price' in peek, 'hidden' in peek], ['novel', false, false, false], '拆開後大家看得到是什麼，看不到字條和價錢'); assert.equal((await other.rpc('gift', { p_id: inGroup.gift.id })).gift.kind, 'novel')
  ok('群裡：大家看得到包裹，只有收的人能拆；字條不給別人看')

  // ---------- 假卡片 ----------
  for (const [who, room, card2] of [[a, ab, { t: 'gift', id: g }], [b, ab, { t: 'gift', id: g }], [z, ab, { t: 'gift', id: g }], [a, ab, { t: 'gift', id: later.gift.id, to: b.id, wrap: 'kraft-twine' }], [a, ab, { t: 'gift' }], [a, ab, { t: 'gift', id: "x' or 1=1" }]]) await fails(who.rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card: card2 }, p_client_id: id() }), 'LINK_FORBIDDEN')
  // 先用同一個訊息編號佔位子：禮物不會變成別的訊息
  const squat = pack({ p_to: b.id }); await a.rpc('send', { p_room: ab, p_kind: 'text', p_body: '佔位子', p_meta: {}, p_client_id: 'gift-' + squat.p_client }); was = await purse(a); await fails(a.rpc('gift_send', squat), 'LINK_BAD'); assert.equal(await purse(a), was)
  ok('假的禮物卡片傳不出去')

  // ---------- 保護中的帳號 ----------
  const kid = await make('小朋友'); await befriend(a, kid); await befriend(kid, b); await setPurse(kid, 500); await db.query("insert into warmth_caps(user_id, caps) values ($1, '{\"minor\": true}') on conflict (user_id) do update set caps = excluded.caps", [kid.uid])
  await fails(kid.rpc('gift_send', pack({ p_to: b.id })), 'LINK_MINOR'); await fails(b.rpc('gift_send', pack({ p_to: kid.id })), 'LINK_MINOR'); assert.equal((await kid.rpc('gift_shop')).plain, 'me'); assert.equal((await b.rpc('gift_shop', { p_to: kid.id })).plain, 'them'); assert.equal((await b.rpc('gift_shop', { p_to: c.id })).plain, undefined)
  assert.equal((await kid.rpc('gift_send', pack({ p_to: b.id, p_gift: 'ginkgo' }))).gift.state, 'sent')
  await db.query('insert into warmth_link_members(room_id, user_id) values ($1,$2)', [gid, kid.id]); await fails(kid.rpc('gift_send', pack({ p_room: gid, p_to: other.id, p_gift: 'ginkgo' })), 'LINK_MINOR'); await fails(other.rpc('gift_send', pack({ p_room: gid, p_to: kid.id, p_gift: 'ginkgo' })), 'LINK_MINOR')
  // 送的時候還可以、到的時候變成保護中：退回
  was = await purse(b); const grown = (await b.rpc('gift_send', pack({ p_to: c.id, p_at: soon() }))).gift.id; await db.query("insert into warmth_caps(user_id, caps) values ($1, '{\"minor\": true}')", [c.uid]); await due(grown); await db.query('select warmth_link__gifts_due()'); assert.equal((await state(grown)).state, 'back'); assert.equal(await purse(b), was); await db.query('delete from warmth_caps where user_id=$1', [c.uid])
  ok('保護中的帳號：只送、只收好友之間免費的')

  // ---------- 禮物櫃給誰看 ----------
  for (const s of (await b.rpc('gifts')).sealed) await b.rpc('gift_open', { p_id: s.id })
  const shelf = await b.rpc('gifts'); assert.ok(shelf.mine && shelf.total === shelf.items.length && shelf.total >= 6 && shelf.givers >= 1)
  assert.deepEqual(await z.rpc('gifts', { p_user: b.id }), { open: false }); assert.deepEqual(await z.rpc('gifts', { p_user: id() }), { open: false }); assert.deepEqual(await d.rpc('gifts', { p_user: a.id }), { open: false }, '封鎖的看不到')
  let view = await c.rpc('gifts', { p_user: b.id }); assert.ok(view.open && !view.mine && !('sealed' in view) && !('seen' in view) && !('givers' in view)); assert.equal(view.total, shelf.total)
  assert.ok(view.items.some((i) => i.side === 'from') && view.items.filter((i) => i.side !== 'from').every((i) => !('note' in i) && !('price' in i) && !('thanked' in i) && !('hidden' in i)))
  assert.equal(view.items.find((i) => i.id === g).from.name, 'Haru', '旅人也認識 Haru，看得到名字'); assert.equal((await other.rpc('gifts', { p_user: b.id })).open, false)
  await befriend(other, b); await db.query('delete from warmth_link_friends where (user_id=$1 and friend_id=$2) or (user_id=$2 and friend_id=$1)', [a.id, other.id]); assert.equal((await other.rpc('gifts', { p_user: b.id })).items.find((i) => i.id === g).from, undefined, '不認識送的人就不寫是誰')
  await b.rpc('gift_seen', { p_who: 'me' }); view = await c.rpc('gifts', { p_user: b.id }); assert.deepEqual([view.open, view.pal, view.person.name, Object.keys(view).length], [false, true, '藍瀨', 3], '櫃子關著，好友還是送得了禮物'); assert.deepEqual(await z.rpc('gifts', { p_user: b.id }), { open: false }); await fails(c.rpc('gift', { p_id: g }), 'LINK_NOT_FOUND')
  await b.rpc('gift_seen', { p_who: 'except', p_people: [c.id] }); assert.equal((await c.rpc('gifts', { p_user: b.id })).open, false); assert.equal((await a.rpc('gifts', { p_user: b.id })).open, true)
  await b.rpc('gift_seen', { p_who: 'all' }); view = await z.rpc('gifts', { p_user: b.id }); assert.deepEqual([view.open, view.pal], [true, false], '不是好友：看得到，送不了'); assert.equal((await c.rpc('gifts', { p_user: b.id })).pal, true); await fails(b.rpc('gift_seen', { p_who: 'x' }), 'LINK_BAD'); assert.equal((await b.rpc('gift_seen')).who, 'all'); await b.rpc('gift_seen', { p_who: 'friends' })
  // 叫法跟別的畫面一樣：我給的備註 → 兩個人說好的暱稱 → 他自己的暱稱
  await db.query('insert into warmth_link_pairs(a, b, nick) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), $3) on conflict (a, b) do update set nick = excluded.nick', [c.id, b.id, '小藍']); assert.equal((await c.rpc('gifts', { p_user: b.id })).person.name, '小藍')
  await db.query('update warmth_link_friends set remark = $3 where user_id = $1 and friend_id = $2', [c.id, b.id, '樓下的藍瀨']); assert.deepEqual([(await c.rpc('gifts', { p_user: b.id })).person.name, (await a.rpc('gifts', { p_user: b.id })).person.name], ['樓下的藍瀨', '藍瀨'], '備註只有我看得到')
  ok('禮物櫃給誰看由本人決定；看不到、沒有這個人、被封鎖都是同一句；不認識送的人就沒有名字')

  // ---------- 字條要兩個人都點頭 ----------
  assert.equal('note' in (await c.rpc('gift', { p_id: g })).gift, false); await b.rpc('gift_set', { p_id: g, p_set: { yes: true } }); assert.equal('note' in (await c.rpc('gift', { p_id: g })).gift, false); assert.deepEqual((await a.rpc('gift', { p_id: g })).gift.yes, { me: false, them: true })
  await a.rpc('gift_set', { p_id: g, p_set: { yes: true, hidden: true } }); assert.equal((await c.rpc('gift', { p_id: g })).gift.note, '寫信給我'); assert.equal(await val('select hidden from warmth_link_gifts where id=$1', g), false, '送的人不能把別人的東西收起來')
  await fails(c.rpc('gift_set', { p_id: g, p_set: { yes: true } }), 'LINK_FORBIDDEN'); await b.rpc('gift_set', { p_id: g, p_set: { yes: false } }); assert.equal('note' in (await c.rpc('gift', { p_id: g })).gift, false)
  ok('字條兩個人都點頭才給別人看，一個人收回就又看不到')

  // ---------- 收起來、擺在最上面 ----------
  const ids = (await b.rpc('gifts')).items.map((i) => i.id); await fails(b.rpc('gift_favs', { p_ids: ids.slice(0, 6) }), 'LINK_LIMIT'); await fails(b.rpc('gift_favs', { p_ids: [wait.blocked] }), 'LINK_NOT_FOUND'); await fails(a.rpc('gift_favs', { p_ids: [g] }), 'LINK_NOT_FOUND')
  await b.rpc('gift_favs', { p_ids: [ids[2], ids[0], ids[1], ids[0]] }); assert.deepEqual((await c.rpc('gifts', { p_user: b.id })).favs.map((i) => i.id), [ids[2], ids[0], ids[1]]); await b.rpc('gift_favs', { p_ids: [ids[0], ids[2]] }); assert.deepEqual((await b.rpc('gifts')).favs.map((i) => i.id), [ids[0], ids[2]])
  await b.rpc('gift_set', { p_id: ids[0], p_set: { hidden: true } }); view = await c.rpc('gifts', { p_user: b.id }); assert.ok(!JSON.stringify(view).includes(ids[0])); await fails(c.rpc('gift', { p_id: ids[0] }), 'LINK_NOT_FOUND')
  const put = await b.rpc('gifts', { p_part: 'hidden' }); assert.deepEqual([put.items.map((i) => i.id), put.put, (await b.rpc('gifts')).favs.length], [[ids[0]], 1, 1]); assert.ok(!JSON.stringify(await c.rpc('gifts', { p_user: b.id, p_part: 'hidden' })).includes(ids[0]), '別人不能用這個方式翻出來'); await b.rpc('gift_set', { p_id: ids[0], p_set: { hidden: false } })
  ok('收起來的只有自己找得到；最上面一層最多五件，順序自己排')

  // ---------- 封鎖送的人之後 ----------
  await b.rpc('block', { p_user: other.id }).catch(() => {}); const enemy = await make('後來封鎖的'); await befriend(enemy, b); const bad = await enemy.rpc('gift_send', pack({ p_to: b.id, p_gift: 'shell', p_note: '難聽的話' }))
  const proof = await b.rpc('gift_open', { p_id: bad.gift.id }); assert.equal(proof.gift.note, '難聽的話'); assert.equal(await val('select (warmth_link__evidence_gift($1, $2)) -> $3 ->> $4', b.id, bad.gift.id, 'evidence', 'text'), '難聽的話'); await assert.rejects(db.query('select warmth_link__evidence_gift($1, $2)', [c.id, bad.gift.id]), /LINK_NOT_FOUND/)
  await b.rpc('block', { p_user: enemy.id }); assert.ok(!JSON.stringify(await b.rpc('gifts')).includes(bad.gift.id)); await fails(b.rpc('gift', { p_id: bad.gift.id }), 'LINK_NOT_FOUND')
  ok('可以檢舉字條；封鎖送的人之後，他送的東西就不再出現')

  // ---------- 通知 ----------
  await calm()
  await db.query("create table if not exists public.warmth_push_subs(user_id uuid); create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text, body text, url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)")
  await db.query('insert into warmth_push_subs select user_id from warmth_link_profiles'); await db.query('delete from warmth_push_queue')
  const ring = await a.rpc('gift_send', pack({ p_room: gid, p_to: b.id })), q = await rows('select user_id, title, body, url, cancelled_at from warmth_push_queue'); assert.deepEqual(q, [{ user_id: b.uid, title: 'Haru', body: '在群裡送了一份禮物給你', url: '/link/room/' + gid, cancelled_at: null }], '只通知收禮物的人，一次')
  await b.rpc('gift_open', { p_id: ring.gift.id }); assert.ok(await val('select cancelled_at from warmth_push_queue')); await db.query('delete from warmth_push_queue')
  await db.query('update warmth_link_members set muted = true where room_id=$1 and user_id=$2', [ab, b.id]); await a.rpc('gift_send', pack({ p_to: b.id })); assert.equal(await count('warmth_push_queue'), 0, '免打擾的聊天不響')
  await b.rpc('pref_set', { p_key: 'notify', p_value: { gift: false } }); await a.rpc('gift_send', pack({ p_room: gid, p_to: b.id })); assert.equal(await count('warmth_push_queue'), 0, '關掉禮物通知就不響')
  ok('通知只給收禮物的人，拆開就收回；免打擾、關掉都不響')

  // ---------- 離開的人、很多件、年度 ----------
  const old = await make('搬走的朋友'); await befriend(old, b); const kept = await old.rpc('gift_send', pack({ p_to: b.id, p_gift: 'postcard', p_note: '保重' })); await b.rpc('gift_open', { p_id: kept.gift.id }); await db.query('delete from warmth_link_profiles where id=$1', [old.id])
  const memo = await b.rpc('gift', { p_id: kept.gift.id }); assert.deepEqual([memo.gift.from, memo.gift.note], [{ name: '已離開的朋友', gone: true }, '保重'], '人走了，東西還在'); await fails(b.rpc('gift_thank', { p_id: kept.gift.id, p_text: '你也是' }), 'LINK_NOT_FOUND')
  await db.query("insert into warmth_link_gifts(client, sender, receiver, kind, note, wrap, price, state, sent_at, opened_at) select gen_random_uuid(), $1, $2, 'orange', '', 'kraft-twine', 0, 'sent', now() - n * interval '1 day', now() - n * interval '1 day' from generate_series(400, 560) n", [a.id, b.id])
  let next = null, got = [], page = 0; do { const r = await b.rpc('gifts', { p_before: next, p_limit: 60 }); got.push(...r.items.map((i) => i.id)); next = r.next; page++ } while (next && page < 10); assert.deepEqual([new Set(got).size, got.length], [(await b.rpc('gifts')).total, (await b.rpc('gifts')).total], '一頁一頁翻，不重複也不漏')
  const year = new Date().getFullYear(), num = await b.rpc('gift_year', { p_year: year }); assert.ok(num.got >= 6 && num.first && num.kinds.length && num.from >= 1 && num.thanks >= 1); assert.ok(!/price|虹幣/.test(JSON.stringify(num))); assert.equal((await b.rpc('gift_year', { p_year: 2001 })).got, 0)
  await db.query('select warmth_link__gifts_sweep()'); assert.equal(await count('warmth_link_gifts where payer is not null and sender is null'), 0)
  ok('離開的人送的還在櫃子裡；一百多件一頁一頁翻；年度數字不算錢')

  // ---------- 三個人、六台裝置、兩個排程同時來 ----------
  const rest = async () => { await calm(); await db.query("update warmth_link_messages set created_at = created_at - interval '2 minutes'") }   // 每分鐘三十則的上限重新算
  await rest(); await db.query('delete from warmth_link_gifts where state = $1', ['wait']); for (const p of [a, b, c]) await setPurse(p, 3000)
  const crew = [], odd = [], made = []; for (const [p, to] of [[a, b], [b, c], [c, a]]) crew.push([p, to, p.rpc], [p, to, await p.second()])
  const lane = async ([, to, rpc], n) => { for (let i = 0; i < 9; i++) {
    const r = await rpc('gift_send', pack({ p_to: to.id, p_gift: ['coffee', 'lamp', 'watch'][(i + n) % 3], p_at: i % 3 === 2 ? soon() : null })).catch((e) => { odd.push(e.message); return null }); if (!r) continue; made.push(r.gift.id)
    const next = [() => r.message && rpc('recall', { p_id: r.message.id }), () => rpc('gift_cancel', { p_id: r.gift.id }), async () => { for (const s of (await rpc('gifts')).sealed.slice(0, 2)) await rpc('gift_open', { p_id: s.id }) }, () => rpc('gift_mine')][(i + n) % 4]
    await Promise.resolve(next()).catch((e) => odd.push(e.message)) } }
  let going = true; const beat = async (c2, fn) => { while (going) { await c2.query(`select warmth_link__${fn}()`).catch((e) => odd.push(e.message)); await new Promise((r) => setTimeout(r, 5)) } }
  const clock = (async () => { while (going) { await db.query("update warmth_link_gifts set due = now() where id in (select id from warmth_link_gifts where state = 'wait' for update skip locked)").catch((e) => odd.push(e.message)); await new Promise((r) => setTimeout(r, 15)) } })()
  const sides = [beat(k1, 'gifts_due'), beat(k2, 'gifts_due'), beat(k2, 'gifts_sweep'), clock]; await Promise.all(crew.map(lane)); going = false; await Promise.all(sides); await rest(); await db.query("update warmth_link_gifts set due = now() where state = 'wait'"); await db.query('select warmth_link__gifts_due()')   // 傳太快的會晚一點再送，不會不見
  assert.deepEqual(odd.filter((m) => !/^LINK_(TOO_LATE|NOT_FOUND|FORBIDDEN|RATE|BAD)/.test(m)), [], '只准有說得清楚的錯，不准互相卡死')
  const spent = await rows("select sender, coalesce(sum(price) filter (where state = 'sent'), 0)::int n, count(*) filter (where state not in ('sent', 'back'))::int stuck from warmth_link_gifts where id = any($1) group by 1", [made])
  for (const p of [a, b, c]) { const r = spent.find((x2) => x2.sender === p.id); assert.deepEqual([await purse(p), r.stuck], [3000 - r.n, 0], p.name) }
  assert.ok(made.length >= 40, '真的送了這麼多：' + made.length); ok(`同時來：${made.length} 份一起送、拆、收回、取消、到時間，沒有卡死，三個錢包都對得上`)

  // ---------- 帳對得起來 ----------
  const net = await rows("select t.ref, sum(t.amount)::int n from warmth_coin_tx t where t.ref like 'gift:%' group by 1"), all = await rows('select client, price, state from warmth_link_gifts where price > 0 and sender is not null'), by = new Map(net.map((r) => [r.ref, r.n]))
  for (const r of all) { const n = by.get('gift:' + r.client) ?? 0; assert.equal(n, r.state === 'back' ? 0 : -r.price, r.client) }
  assert.equal(await count("warmth_link_gifts where state = 'sending'"), 0); assert.equal(await count('warmth_wallets where coins < 0'), 0)
  ok(`帳本對得起來：${all.length} 份付費的禮物，送到的扣剛好，退回的剛好歸零`)
})

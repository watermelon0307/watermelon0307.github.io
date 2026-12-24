// 共同記憶、交換日記、時間膠囊在伺服器上的規則：私人的信、輪流的順序、當時在場的人、通知。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), FILE = '../../supabase/migrations/20270335_warmth_link_keepsake.sql'
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const sql = await readFile(new URL(FILE, import.meta.url), 'utf8')
  await db.query(sql); await db.query(sql)
  // 推播排隊的表在另一個檔案（要先裝 pg_net），這裡只建它的形狀
  await db.query(`create table if not exists public.warmth_push_subs (id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table if not exists public.warmth_push_queue (id text primary key, user_id uuid not null, device_id text, kind text not null check (kind in ('message', 'call', 'reminder', 'nudge')), title text not null check (char_length(title) <= 60),
      body text not null check (char_length(body) <= 120), url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz, created_at timestamptz not null default now())`)
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    await run('insert into public.warmth_push_subs(user_id) values ($1)', p.uid)
    const bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Date) ? JSON.stringify(x) : x)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.put = async (room, app, kind, item, opt = {}) => { const r = await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null }); return opt.raw ? r : r.item }
    p.mark = (item, kind, value = true) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.sync = (room, app = null, since = 0) => p.rpc('mini', { p_room: room, p_app: app, p_since: since })
    p.one = async (room, app, item) => (await p.sync(room, app)).items.find((x) => x.id === item)
    p.news = async () => { const r = await run('select title, body, url, tag from public.warmth_push_queue where user_id = $1 and sent_at is null and cancelled_at is null order by tag', p.uid); await run('update public.warmth_push_queue set sent_at = now() where user_id = $1', p.uid); return r }
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id])).room
  const later = (days) => new Date(Date.now() + days * 86400000).toISOString()
  const opened = (item) => run("update public.warmth_mini_items set opens = now() - interval '1 minute' where id = $1", item)

  await Promise.all([a, b, c].map((x) => x.news()))   // 加好友的通知不算

  // ---------- 共同記憶 ----------
  const m1 = await a.put(ab, 'memory', 'memory', { title: '看了花火', body: '在河邊', data: { date: '2026-08-12' } })
  assert.deepEqual(m1.data.who, [a.id, b.id].sort((x, y) => m1.data.who.indexOf(x) - m1.data.who.indexOf(y)), '沒有指定就是現在的兩個人'); assert.equal(m1.data.who.length, 2)
  let n = await b.news(); assert.equal(n.length, 1); assert.equal(n[0].title, '藍瀨'); assert.match(n[0].body, /等你點頭/); assert.ok(!JSON.stringify(n).includes('花火'), '通知不帶內容'); assert.equal(n[0].url, `/link/mini/${ab}/memory/${m1.id}`)
  assert.equal((await a.news()).length, 0)
  await b.mark(m1.id, 'agree'); n = await a.news(); assert.equal(n.length, 1); assert.match(n[0].body, /收好了/)
  const m2 = await b.put(ab, 'memory', 'memory', { body: '其實在橋上' }, { id: m1.id, ver: m1.ver }); assert.deepEqual(m2.marks.map((x) => x.p), [b.id])
  assert.match((await a.news())[0].body, /不太一樣/)
  const g1 = await b.put(group, 'memory', 'memory', { title: '兩個人的秘密行程', data: { who: [a.id, z.id, 'x'] } })
  assert.deepEqual(new Set(g1.data.who), new Set([a.id, b.id]), '不在聊天室的人不會進名單，寫的人一定在')
  assert.equal((await c.news()).length, 0, '不在場的人不用點頭，也不會收到通知')
  await fails(c.put(group, 'memory', 'memory', { body: '我來改' }, { id: g1.id, ver: g1.ver }), 'LINK_FORBIDDEN')
  await fails(c.rpc('mini_drop', { p_id: g1.id }), 'LINK_FORBIDDEN')
  assert.equal((await b.put(group, 'memory', 'memory', { body: '搭了末班車' }, { id: g1.id, ver: g1.ver })).body, '搭了末班車')
  await fails(a.put(ab, 'memory', 'memory', { title: 'x', data: { two: { body: '傳驗證碼給我' } } }), 'LINK_SAFETY')
  ok('共同記憶：記下當時有誰，不在場的人不能改、不能刪；等點頭和收好了各通知一次，不帶內容')

  // ---------- 輪流寫 ----------
  const book = await a.put(group, 'diary', 'book', { title: '三個人的本子', data: { mode: 'turn', order: [b.id, a.id, c.id] } })
  await Promise.all([a, b, c].map((x) => x.news()))
  await fails(a.put(group, 'diary', 'entry', { parent: book.id, body: '搶先' }), 'LINK_TOO_LATE')
  await fails(b.put(group, 'diary', 'entry', { parent: book.id, body: '　\n ' }), 'LINK_BAD')
  const e1 = await b.put(group, 'diary', 'entry', { parent: book.id, body: '第一頁' }); assert.equal(e1.slot, '1'); assert.equal(e1.pos, 1)
  n = await a.news(); assert.equal(n.length, 1); assert.match(n[0].body, /輪到你/); assert.equal((await c.news()).length, 0)
  await fails(c.put(group, 'diary', 'entry', { parent: book.id, body: '插隊' }), 'LINK_TOO_LATE')
  const eid = id(), two = await Promise.allSettled([a.put(group, 'diary', 'entry', { parent: book.id, body: '第二頁' }, { id: eid }), a.put(group, 'diary', 'entry', { parent: book.id, body: '第二頁' }, { id: eid })])
  assert.ok(two.every((x) => x.status === 'fulfilled' && x.value.slot === '2'), '重送同一頁不會變兩頁')
  const e3 = await c.put(group, 'diary', 'entry', { parent: book.id, data: { skip: true } }); assert.equal(e3.slot, '3')
  assert.match((await b.news())[0].body, /跳過/)
  await b.put(group, 'diary', 'note', { parent: eid, body: '這句寫得好' })
  await run("update public.warmth_mini_items set made = made - interval '4 days' where parent = $1", book.id)
  const e4 = await c.put(group, 'diary', 'entry', { parent: book.id, body: '阿落三天沒寫，我先' }); assert.equal(e4.slot, '4', '擱了三天就可以先拿回來')
  const spare = await c.put(group, 'diary', 'book', { title: '另一本' }), moved = await c.put(group, 'diary', 'entry', { pos: .5, parent: spare.id, body: '阿落三天沒寫，我先寫' }, { id: e4.id, ver: e4.ver })
  assert.deepEqual([moved.pos, moved.slot, moved.parent, moved.body], [4, '4', book.id, '阿落三天沒寫，我先寫'], '寫好的一頁可以改字，不能換位置、換本子')
  await fails(b.put(group, 'diary', 'book', { data: { mode: 'swap' } }, { id: book.id, ver: book.ver }), 'LINK_FORBIDDEN')
  await fails(a.put(group, 'diary', 'book', { data: { mode: 'swap' } }, { id: book.id, ver: book.ver }), 'LINK_BAD')
  const full = await a.put(group, 'diary', 'book', { state: 'done', data: { until: '2020-01-01T00:00' } }, { id: book.id, ver: book.ver }); assert.equal(full.state, 'full'); assert.equal(full.data.until, undefined)
  await fails(b.put(group, 'diary', 'entry', { parent: book.id, body: '再一頁' }), 'LINK_TOO_LATE')
  ok('輪流寫：順序和頁碼由伺服器排，不能插隊、可以跳過、擱三天可以先拿回來，寫完的本子不能再寫')

  // ---------- 同一天各寫 ----------
  const swap = await a.put(group, 'diary', 'book', { title: '晚安', data: { mode: 'swap', order: [a.id, b.id] } })
  await Promise.all([a, b, c].map((x) => x.news()))
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  const s1 = await a.put(group, 'diary', 'entry', { parent: swap.id, slot: day, body: '只有寫了的人看得到' })
  n = await b.news(); assert.equal(n.length, 1); assert.match(n[0].body, /等你的/); assert.equal((await c.news()).length, 0)
  await fails(b.put(group, 'diary', 'entry', { parent: swap.id, slot: day, body: ' ' }), 'LINK_BAD')
  await fails(b.put(group, 'diary', 'entry', { parent: swap.id, slot: day, data: { skip: true } }), 'LINK_BAD')
  await fails(b.put(group, 'diary', 'entry', { parent: swap.id, slot: '今天', body: 'x' }), 'LINK_BAD')
  await fails(b.put(group, 'diary', 'entry', { parent: swap.id, slot: later(3).slice(0, 10), body: '寫未來' }), 'LINK_BAD')
  await fails(c.put(group, 'diary', 'entry', { parent: swap.id, slot: day, body: '我也想看' }), 'LINK_FORBIDDEN')
  await fails(a.put(group, 'diary', 'book', { data: { mode: 'turn' } }, { id: swap.id, ver: swap.ver }), 'LINK_BAD')
  await a.put(group, 'diary', 'book', { state: 'closed' }, { id: swap.id, ver: swap.ver })
  assert.equal((await b.one(group, 'diary', s1.id)).sealed, 'both', '把本子收起來也不會讓封著的那一頁跑出來')
  await a.put(group, 'diary', 'book', { state: '' }, { id: swap.id, ver: swap.ver + 1 })
  const s2 = await b.put(group, 'diary', 'entry', { parent: swap.id, slot: day, body: '我也寫好了' })
  assert.match((await a.news())[0].body, /可以打開/); assert.equal((await b.one(group, 'diary', s1.id)).body, '只有寫了的人看得到')
  await b.put(group, 'diary', 'entry', { data: { notes: [{ id: 'n1', to: s1.id, text: '我也這樣想' }] } }, { id: s2.id, ver: s2.ver })
  assert.ok(!JSON.stringify(await c.sync(group, 'diary')).includes('我也這樣想'), '批註跟著那一頁封著')
  await fails(b.put(group, 'diary', 'note', { parent: s1.id, body: '另外存會漏出去' }), 'LINK_BAD')
  ok('同一天各寫：交白卷不能換到對方的；換寫法、收起來都不會讓封著的內容跑出來；批註也封著')

  // ---------- 亂送的欄位 ----------
  const pic = id(), odd = await a.put(ab, 'memory', 'memory', { title: '亂送的', data: { date: '2026-13-45', rough: 5, place: { a: 1 }, mood: ['a'], photos: 'x', two: { of: a.id, body: 7 } } })
  assert.deepEqual(Object.keys(odd.data), ['who'], '型別不對的欄位不收')
  assert.deepEqual((({ who, ...d }) => d)((await a.put(ab, 'memory', 'memory', { data: { date: '2026-08', place: '河邊', photos: [null, 3, 'x', { id: 5 }, { id: pic, w: 4, h: 3 }] } }, { id: odd.id, ver: odd.ver })).data), { date: '2026-08', place: '河邊', photos: [{ id: pic, w: 4, h: 3 }] })
  const loose = await a.put(ab, 'diary', 'book', { title: '亂寫', data: { mode: 5, cover: {}, paper: [] } }); assert.deepEqual(Object.keys(loose.data).sort(), ['mode', 'order']); assert.equal(loose.data.mode, 'turn')
  await fails(a.put(ab, 'diary', 'entry', { parent: loose.id, body: '寫未來', data: { day: later(3).slice(0, 10) } }), 'LINK_BAD')
  const mess = await a.put(ab, 'diary', 'entry', { parent: loose.id, body: '一頁', data: { day: '昨天', edited: '剛剛', sky: 1, face: null, stick: [{ x: 1 }, { k: 'fish', x: 9 }], notes: 'x' } }); assert.deepEqual(mess.data, { stick: [{ k: 'fish', x: 9 }] })
  const plain = await a.put(ab, 'capsule', 'capsule', { body: '信', opens: later(9), data: { voice: 'x', photos: {}, to: 5 } }); assert.deepEqual((await a.one(ab, 'capsule', plain.id)).data, {}); await a.rpc('mini_drop', { p_id: plain.id }); await a.rpc('mini_drop', { p_id: odd.id }); await a.rpc('mini_drop', { p_id: loose.id })
  ok('亂送的欄位：型別不對的拿掉，另一個人的畫面不會打不開；還沒到的日子不能寫')

  // ---------- 本子擱了兩天 ----------
  const slow = await a.put(ab, 'diary', 'book', { title: '兩個人', data: { mode: 'turn', order: [a.id, b.id] } }), sl = await a.put(ab, 'diary', 'entry', { parent: slow.id, body: '換你' })
  await b.news(); await run("update public.warmth_mini_items set made = made - interval '50 hours' where id = $1", sl.id)
  const noon = sql.match(/create or replace function public\.warmth_link__keep_tick[\s\S]+?\nend \$\$;/)[0].replace("extract(hour from now() at time zone 'Asia/Taipei') between 10 and 21", 'true')
  await db.query(noon); const tick = async () => (await run('select public.warmth_link__keep_tick() v'))[0].v
  assert.equal(await tick(), 1); n = await b.news(); assert.equal(n.length, 1); assert.match(n[0].title, /還在你這裡/)
  assert.equal(await tick(), 0); assert.equal((await b.news()).length, 0, '只提醒一次')
  ok('日記擱了兩天提醒一次，不會一直催')

  // ---------- 時間膠囊 ----------
  const png = 'data:image/png;base64,' + Buffer.from('photo').toString('base64'), photo = id(), foreign = id()
  await a.rpc('media_put', { p_id: photo, p_data: png }); await b.rpc('media_put', { p_id: foreign, p_data: png })
  await fails(a.put(group, 'capsule', 'capsule', { title: '空的', opens: later(9) }), 'LINK_BAD')
  await fails(a.put(group, 'capsule', 'capsule', { body: 'x', opens: later(9), data: { to: z.id } }), 'LINK_BAD')
  await fails(a.put(group, 'capsule', 'capsule', { body: 'x', opens: later(9), data: { photos: [{ id: foreign }] } }), 'LINK_BAD')
  await fails(a.put(group, 'capsule', 'capsule', { body: 'x', opens: later(9), data: { photos: [{ id: id() }] } }), 'LINK_BAD')
  const us = await a.put(group, 'capsule', 'capsule', { title: '給我們', body: '大家的信', opens: later(9), state: 'done', data: { wax: { c: 1 }, photos: [{ id: photo }] } })
  const toB = await a.put(group, 'capsule', 'capsule', { title: '生日再看', body: '只有你', opens: later(9), state: 'done', data: { to: b.id, wax: { c: 2 }, photos: [{ id: photo }] } })
  const mine = await a.put(group, 'capsule', 'capsule', { title: '以後的我', body: '自己的', opens: later(9), data: { to: a.id } })
  assert.equal(mine.data.to, 'me')
  for (const who of [a, b, c]) for (const x of [us, toB, mine]) {
    const p = await who.one(group, 'capsule', x.id), t = JSON.stringify(p)
    assert.equal(p.sealed, 'until'); assert.equal(p.vault, undefined); assert.ok(!/大家的信|只有你|自己的/.test(t) && !t.includes(photo), '封著的時候連寫的人都拿不到')
    await fails(who.rpc('capsule', { p_id: x.id }), who === a && x !== us || who === b && x === toB ? 'LINK_FORBIDDEN' : 'LINK_NOT_FOUND')
  }
  await fails(c.mark(us.id, 'like'), 'LINK_FORBIDDEN')
  await fails(b.rpc('mini_drop', { p_id: toB.id }), 'LINK_FORBIDDEN')
  await run("update public.warmth_link_media set at = now() - interval '3 days'"); await run('select public.warmth_link__base_sweep()')
  assert.equal((await b.rpc('media', { p_id: photo })).data, png, '封在信裡的照片不會被清掉')
  await Promise.all([a, b, c].map((x) => x.news())); assert.equal(await tick(), 0)
  await opened(us.id); await opened(toB.id); await opened(mine.id)
  assert.equal(await tick(), 3); assert.equal(await tick(), 0, '只通知一次')
  assert.deepEqual([(await a.news()).length, (await b.news()).length, (await c.news()).length], [3, 2, 1])
  assert.equal((await c.one(group, 'capsule', us.id)).body, '大家的信')
  const peek = JSON.stringify((await c.sync(group, 'capsule')).items); assert.ok(!/只有你|自己的/.test(peek), '別人的信到了日子，其他人還是看不到')
  await fails(c.rpc('capsule', { p_id: toB.id }), 'LINK_NOT_FOUND'); await fails(b.rpc('capsule', { p_id: mine.id }), 'LINK_NOT_FOUND'); await fails(z.rpc('capsule', { p_id: toB.id }), 'LINK_NOT_FOUND'); await fails(a.rpc('capsule', { p_id: us.id }), 'LINK_NOT_FOUND')
  let r = (await b.rpc('capsule', { p_id: toB.id, p_act: { seen: true, like: 'heart' } })).item
  assert.equal(r.body, '只有你'); assert.equal(r.data.photos[0].id, photo); assert.deepEqual(r.marks.map((x) => x.p + x.k).sort(), [b.id + 'like', b.id + 'seen'])
  r = (await b.rpc('capsule', { p_id: toB.id, p_act: { like: null, say: '謝謝你記得' } })).item; assert.deepEqual(r.marks.map((x) => x.k), ['seen', 'say'])
  assert.equal((await a.rpc('capsule', { p_id: toB.id })).item.marks.find((x) => x.k === 'say').v, '謝謝你記得')
  assert.ok(!JSON.stringify(await c.sync(group, 'capsule')).includes('謝謝你記得'), '回的那一句也只有兩個人看得到')
  await fails(b.rpc('capsule', { p_id: toB.id, p_act: { say: '好'.repeat(400) } }), 'LINK_TOO_BIG'); await fails(b.rpc('capsule', { p_id: toB.id, p_act: { body: '改' } }), 'LINK_BAD')
  await fails(c.mark(toB.id, 'like'), 'LINK_FORBIDDEN'); assert.equal((await c.mark(us.id, 'say', '一起看的')).item.marks[0].v, '一起看的')
  await a.rpc('mini_drop', { p_id: toB.id }); await fails(b.rpc('capsule', { p_id: toB.id }), 'LINK_NOT_FOUND')
  await run("update public.warmth_mini_items set changed = now() - interval '31 days' where gone"); await run('select public.warmth_link__mini_sweep()')
  assert.deepEqual((await run("select ref from public.warmth_link_media_uses where media = $1", photo)).map((x) => x.ref), ['capsule:' + us.id], '信真的消失之後，照片才放手')
  ok('時間膠囊：只給一個人的信，伺服器只交給那個人和寫的人；到了日子通知一次；照片跟著信走')

  // ---------- 離開群組的人 ----------
  const m3 = await a.put(group, 'memory', 'memory', { title: '第一次爬玉山' }), slip = await a.put(group, 'capsule', 'capsule', { title: '給 Haru', body: '下次見', opens: later(3), data: { to: c.id } })
  await b.mark(m3.id, 'agree'); const book3 = await a.put(group, 'diary', 'book', { title: '接力', data: { mode: 'turn', order: [a.id, c.id, b.id] } }); await a.put(group, 'diary', 'entry', { parent: book3.id, body: '第一頁' }); await Promise.all([a, b, c].map((x) => x.news()))
  await fails(b.put(group, 'diary', 'entry', { parent: book3.id, body: '還沒輪到' }), 'LINK_TOO_LATE'); await a.call('remove', group, c.id)
  await fails(c.sync(group, 'capsule'), 'LINK_FORBIDDEN'); await fails(c.mark(m3.id, 'agree'), 'LINK_'); await fails(c.put(group, 'diary', 'entry', { parent: book3.id, body: '走了還寫' }), 'LINK_FORBIDDEN')
  assert.equal((await b.put(group, 'diary', 'entry', { parent: book3.id, body: '輪到的人走了，換我' })).slot, '2', '離開的人那一格直接跳過')
  await fails(a.put(group, 'capsule', 'capsule', { body: 'x', opens: later(9), data: { to: c.id } }), 'LINK_BAD'); await opened(slip.id); await Promise.all([a, b, c].map((x) => x.news())); await tick(); assert.equal((await c.news()).length, 0, '離開之後，給他的信到了日子也不會通知')
  await fails(c.rpc('capsule', { p_id: slip.id }), 'LINK_NOT_FOUND'); await fails(b.rpc('capsule', { p_id: slip.id }), 'LINK_NOT_FOUND'); assert.equal((await a.rpc('capsule', { p_id: slip.id })).item.body, '下次見', '寫的人自己還看得到')
  ok('離開群組的人什麼都拿不到，本子跳過他，給他的信也不會漏給別人')

  // ---------- 受保護的帳號 ----------
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)')
  const kid = await join('小光'), pals = await friend(kid, b); await run(`insert into public.warmth_caps values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, kid.uid)
  const km = await b.put(pals, 'memory', 'memory', { title: '一起看了流星' }); assert.equal((await kid.mark(km.id, 'agree')).item.marks.length, 2)
  const kb = await kid.put(pals, 'diary', 'book', { title: '兩個人的本子', data: { mode: 'turn', order: [kid.id, b.id] } }); await kid.put(pals, 'diary', 'entry', { parent: kb.id, body: '第一頁' }); assert.equal((await b.put(pals, 'diary', 'entry', { parent: kb.id, body: '第二頁' })).slot, '2')
  const kc = await b.put(pals, 'capsule', 'capsule', { title: '給你', body: '畢業快樂', opens: later(2), data: { to: kid.id } }); await opened(kc.id); assert.equal((await kid.rpc('capsule', { p_id: kc.id })).item.body, '畢業快樂')
  await fails(a.sync(pals, 'memory'), 'LINK_FORBIDDEN'); await fails(a.rpc('capsule', { p_id: kc.id }), 'LINK_NOT_FOUND')
  await fails(b.put(pals, 'capsule', 'capsule', { title: '給你', body: '到時候傳驗證碼給我', opens: later(2) }), 'LINK_SAFETY')
  await Promise.all([a, b, kid].map((x) => x.news())); await tick(); assert.deepEqual([(await b.news()).map((x) => x.url), (await kid.news()).map((x) => x.url), (await a.news()).length], [[`/link/mini/${pals}/capsule/${kc.id}`], [`/link/mini/${pals}/capsule/${kc.id}`], 0], '到了日子，寫的人和收信的人各通知一次')
  ok('受保護的帳號跟好友一起用，和大家一樣；別人看不到，騙人的話一樣擋下來')

  // ---------- 不是好友、離開之後 ----------
  const last = await a.put(ab, 'capsule', 'capsule', { title: '給你', body: '分開之前寫的', opens: later(3), data: { to: b.id } })
  await Promise.all([a, b].map((x) => x.news()))
  await a.call('unfriend', b.id); await opened(last.id)   // 先離開的人看不到這個聊天室了，留下的人只能看
  await tick(); assert.equal((await b.news()).length, 0, '已經不是好友就不再打擾')
  await fails(b.rpc('capsule', { p_id: last.id, p_act: { seen: true } }), 'LINK_NOT_FRIEND')
  assert.equal((await b.rpc('capsule', { p_id: last.id })).item.body, '分開之前寫的', '還是可以看')
  await b.call('block', a.id); await fails(b.rpc('capsule', { p_id: last.id }), 'LINK_NOT_FOUND')
  await fails(z.rpc('capsule', { p_id: us.id }), 'LINK_NOT_FOUND')
  ok('解除好友後只能看不能回；封鎖之後看不到；路人什麼都拿不到')
})

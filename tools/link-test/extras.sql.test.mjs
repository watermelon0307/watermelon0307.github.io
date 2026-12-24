// 聊天的工具：訊息串、跳到一則、搜尋、收藏、書籤、聊天記錄、逐條轉發、提醒、定時傳送、@。用真的 PostgreSQL，每個人各自的連線。
import { strict as assert } from 'node:assert'
import { randomUUID as uuid } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
await withRoomDatabase('20270316_warmth_link_extras.sql', async ({ db, person, session, load }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  const fails = (p, code, text) => assert.rejects(p, (e) => e.message.startsWith(code) && (!text || e.message.includes(text)), code)
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  let k = 0; const cid = () => 'c' + ++k
  const befriend = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((i) => i.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const say = (p, room, body, meta = {}) => p.call('send', room, 'text', body, meta, cid())
  const calm = () => run("update warmth_link_messages set created_at = created_at - interval '10 minutes' where created_at > now() - interval '5 minutes'")   // 過了一段時間：每分鐘 30 則的限制不會擋到測試，也過了可以撤回的時間
  const due = (id, table = 'outbox') => run(`update warmth_link_${table} set due = now() - interval '1 second' where id = $1`, id)

  // ---------- 從舊資料升上來：回覆歸成一串、收藏的記號變成副本 ----------
  const a = await person('Haru'), b = await person('藍瀨'), c = await person('旅人'), room = await befriend(a, b)
  const old1 = await say(a, room, '週末去海邊嗎'), old2 = await say(b, room, '好啊', { reply: old1.id }), old3 = await say(a, room, '那我帶傘', { reply: old2.id })
  await a.call('manage', old2.id, 'save')
  await load(); await load()
  assert.deepEqual((await run('select id::int, thread::int from warmth_link_messages where reply_to is not null order by id')).map((r) => [r.id, r.thread]), [[old2.id, old1.id], [old3.id, old1.id]], '回覆的回覆也算同一串')
  assert.deepEqual((await a.call('favs')).favs.map((f) => [f.mid, f.body, f.by, f.live]), [[old2.id, '好啊', '藍瀨', true]])
  assert.equal((await run('select count(*)::int n from warmth_friend_marks'))[0].n, 0)
  assert.deepEqual((await a.call('saved', room)).map((m) => m.id), [old2.id], '舊的入口照樣讀得到')
  ok('重複執行兩次；以前的回覆和收藏都接得上')

  // ---------- 訊息串與引用 ----------
  const page = await b.call('messages', room), at = (id, list = page.messages) => list.find((m) => m.id === id)
  assert.equal(at(old1.id).n, 2); assert.equal(at(old2.id).thread, old1.id); assert.deepEqual([at(old2.id).ref.name, at(old2.id).ref.text], ['Haru', '週末去海邊嗎'])
  assert.equal('n' in at(old2.id), false); assert.equal('ref' in at(old1.id), false)
  const t1 = await b.call('thread', room, old3.id); assert.deepEqual([t1.root.id, t1.n, t1.replies.map((m) => m.id)], [old1.id, 2, [old2.id, old3.id]], '從任何一則回覆都打得開整串')
  await fails(c.call('thread', room, old1.id), 'LINK_FORBIDDEN'); await fails(b.call('thread', room, 999999), 'LINK_NOT_FOUND')
  const late = await say(b, room, '算了不去', { reply: old1.id }); assert.equal((await a.call('changes', room, [old1.id]))[old1.id].n, 3)
  await b.call('recall', late.id); assert.equal((await a.call('changes', room, [old1.id]))[old1.id].n, 2, '撤回的回覆不算')
  const root2 = await say(b, room, '今晚的電影幾點'), rep2 = await say(a, room, '八點', { reply: root2.id }); await b.call('recall', root2.id)
  const gone = (await a.call('changes', room, [rep2.id]))[rep2.id]; assert.equal(gone.ref, null, '原本那一則撤回了，引用的文字也要不見')
  assert.deepEqual([(await a.call('thread', room, rep2.id)).root, (await a.call('thread', room, rep2.id)).replies.length], [null, 1])
  ok('訊息串：回覆數、引用原文；撤回之後都跟著收回')

  // ---------- 表情回應 ----------
  assert.deepEqual(await b.call('react', old1.id, '🎉'), [{ emoji: '🎉', n: 1, mine: true }]); assert.deepEqual((await a.call('changes', room, [old1.id]))[old1.id].reactions, [{ emoji: '🎉', n: 1, mine: false }])
  assert.deepEqual(await b.call('react', old1.id, '👍'), [{ emoji: '👍', n: 1, mine: true }], '一人一個，換一個就是換掉'); assert.deepEqual(await b.call('react', old1.id, null), [])
  await fails(b.call('react', old1.id, '<b>'), 'LINK_BAD'); await fails(b.call('react', old1.id, '👍👍'), 'LINK_BAD'); await fails(c.call('react', old1.id, '👍'), 'LINK_FORBIDDEN')
  ok('表情回應：一人一個，只收清單裡的')

  // ---------- 跳到一則 ----------
  await run('insert into warmth_link_messages(room_id, sender_id, kind, body, created_at) select $1, case when i % 2 = 0 then $2::uuid else $3::uuid end, \'text\', \'第 \' || i || \' 句\', \'2026-03-01 08:00+08\'::timestamptz + make_interval(hours => i * 6) from generate_series(1, 200) i', room, a.id, b.id)
  await run("update warmth_link_messages set created_at = '2026-02-20 08:00+08'::timestamptz + make_interval(mins => id::int) where room_id = $1 and body not like '第 %'", room)
  const ids = (await run("select id::int from warmth_link_messages where room_id = $1 and body like '第 %' order by id", room)).map((r) => r.id)
  await run('update warmth_link_rooms set last_id = (select max(id) from warmth_link_messages where room_id = $1) where id = $1', room)
  const near = await a.call('around', room, ids[99], null, 20); assert.deepEqual([near.target, near.messages.length, near.more, near.newer, near.gone], [ids[99], 20, true, true, false]); assert.ok(near.messages.some((m) => m.id === ids[99]))
  const byday = await a.call('around', room, null, '2026-03-11T00:00:00+08:00', 20); assert.equal(at(byday.target, byday.messages).body, '第 39 句')
  assert.equal((await a.call('around', room, ids[0], null, 80)).messages.at(-1).id, ids[40]); assert.equal((await a.call('around', room, late.id, null, 20)).gone, true, '撤回的那一則：說它不在了，附近的照給')
  await fails(c.call('around', room, ids[5]), 'LINK_FORBIDDEN')
  const days = await a.call('talk_days', room, [1, 2, 3, 4].map((d) => `2026-03-0${d}T00:00:00+08:00`)); assert.deepEqual(days.days, [0, 1, 2]); assert.ok(days.first)
  assert.deepEqual((await a.call('talk_days', room, ['2025-01-01T00:00:00Z', '2025-01-02T00:00:00Z'])).days, []); await fails(c.call('talk_days', room, ['2025-01-01', '2025-01-02']), 'LINK_FORBIDDEN'); await fails(a.call('talk_days', room, []), 'LINK_BAD')
  ok('跳到任何一則：前後都拿得到，用日期也可以')

  // ---------- 搜尋 ----------
  const seek = (p, r, q, o = {}, before = null) => p.call('seek', r, q, o, before)
  await calm(); await run('update warmth_link_messages set created_at = now() where room_id = $1 and id > $2', room, ids.at(-1))
  const link = await say(b, room, '票在這裡 https://example.test/ticket 記得買'), img = await b.call('send', room, 'image', '', { img: PNG, w: 1, h: 1 }, cid())
  const file = await b.call('send', room, 'asset', '', { name: '行程表.pdf', mime: 'application/pdf', data: Buffer.from('trip').toString('base64') }, cid()), card = await b.call('send', room, 'card', '', { card: { t: 'person', id: b.id } }, cid())
  assert.deepEqual((await seek(a, room, '第 10')).hits.map((h) => h.id).includes(ids[9]), true); assert.deepEqual((await seek(a, room, '海邊')).hits.map((h) => [h.id, h.by]), [[old1.id, 'Haru']])
  assert.deepEqual((await seek(a, room, 'TICKET 票')).hits.map((h) => h.id), [link.id], '幾個詞都要有，不分大小寫')
  for (const [type, id] of [['link', link.id], ['image', img.id], ['file', file.id], ['card', card.id]]) assert.deepEqual((await seek(a, room, '', { type })).hits.map((h) => h.id), [id], type)
  assert.deepEqual((await seek(a, room, '行程')).hits.map((h) => [h.name, h.sort]), [['行程表.pdf', 'file']]); assert.equal(JSON.stringify(await seek(a, room, '', { type: 'image' })).includes('base64'), false, '結果裡不放圖片內容')
  assert.deepEqual((await seek(a, room, '句', { from: b.id, since: '2026-03-01T00:00:00+08:00', until: '2026-03-02T00:00:00+08:00' })).hits.map((h) => h.id), [ids[0]])
  const first = await seek(a, room, '句'); assert.equal(first.hits.length, 40); const more = await seek(a, room, '句', {}, first.next); assert.equal(more.hits[0].id, first.hits.at(-1).id - 1, '接著往前找，不重複不漏掉')
  await fails(seek(c, room, '海邊'), 'LINK_FORBIDDEN'); await fails(seek(a, room, 'x'.repeat(81)), 'LINK_BAD'); await fails(seek(a, room, '', { type: 'secret' }), 'LINK_BAD'); await fails(seek(a, room, '', { since: 'x' }), 'LINK_BAD'); await fails(seek(a, null, ''), 'LINK_BAD')
  const room2 = await befriend(b, c); await say(c, room2, '海邊的照片傳你了')
  const all = await seek(b, null, '海邊'); assert.deepEqual(all.rooms.map((r) => [r.room, r.name, r.hits.length]), [[room2, '旅人', 1], [room, 'Haru', 1]], '全部聊天室，照最近說話的順序'); assert.deepEqual((await seek(a, null, '海邊')).rooms.map((r) => r.room), [room], '別人的聊天室不會出現')
  await b.call('clear', room); assert.deepEqual((await seek(b, null, '海邊')).rooms.map((r) => r.room), [room2], '清空之前的不會再找到'); assert.deepEqual((await seek(b, room, '句')).hits, [])
  const group = (await b.call('group_create', '讀書會', [a.id, c.id])).room; await calm()
  await say(c, group, '海邊那本小說看完了'); assert.equal((await seek(a, group, '小說')).hits.length, 1); await a.call('block', c.id); assert.equal((await seek(a, group, '小說')).hits.length, 0, '封鎖的人說的話找不到'); assert.equal((await seek(a, null, '小說')).rooms.length, 0); await a.call('unblock', c.id)
  await b.call('remove', group, a.id); await fails(seek(a, group, '小說'), 'LINK_FORBIDDEN'); assert.equal((await seek(a, null, '小說')).rooms.length, 0, '離開的群組找不到'); await b.call('invite', group, [a.id])
  await run("insert into warmth_link_messages(room_id, sender_id, kind, body, created_at) select $1, $2, 'text', '填滿用的一句話 ' || i, now() - interval '1 day' from generate_series(1, 60000) i", group, b.id)
  const t = Date.now(), wide = await seek(b, group, '不存在的字'); assert.ok(Date.now() - t < 3000, '大聊天室花了 ' + (Date.now() - t) + ' 毫秒'); assert.ok(wide.next > 0, '沒找完要說還有更早的'); await run("delete from warmth_link_messages where body like '填滿用的%'")
  ok('搜尋：詞、種類、誰說的、日期；清空、封鎖、離開之後找不到；大聊天室一段一段找')

  // ---------- 收藏 ----------
  await calm(); await run("delete from warmth_link_rate")
  const s1 = await say(c, group, '讀到第三章了'), s2 = await c.call('send', group, 'image', '', { img: PNG, w: 1, h: 1 }, cid()), s3 = await c.call('send', group, 'asset', '', { name: 'notes.txt', mime: 'text/plain', data: Buffer.from('重點').toString('base64') }, cid())
  const saved = await a.call('fav_save', [s1.id, s2.id, s3.id, 999999]); assert.equal(saved.ids.length, 3, '看不到的跳過'); assert.equal((await a.call('fav_save', [s1.id])).ids[0], saved.ids[0], '同一則不會收兩次')
  await fails(a.call('fav_save', [999999]), 'LINK_NOT_FOUND'); await fails(a.call('fav_save', []), 'LINK_BAD')
  await a.call('fav_set', saved.ids[0], ['讀書', ' 讀書 ', '', '第三章'], '週會要提'); const favs = await a.call('favs'); assert.deepEqual(favs.favs.find((f) => f.id === saved.ids[0]).tags, ['讀書', '第三章']); assert.deepEqual(favs.tags, ['第三章', '讀書'].sort()); assert.equal(favs.n, 4)
  assert.deepEqual((await a.call('favs', { type: 'image' })).favs.map((f) => f.mid), [s2.id]); assert.deepEqual((await a.call('favs', { query: '週會' })).favs.map((f) => f.mid), [s1.id]); assert.deepEqual((await a.call('favs', { tag: '讀書' })).favs.length, 1); assert.equal((await a.call('favs', { room: group })).favs.length, 3)
  await fails(c.call('fav_set', saved.ids[0], ['x']), 'LINK_NOT_FOUND'); await fails(c.call('fav_file', saved.ids[1]), 'LINK_NOT_FOUND'); assert.equal((await a.call('fav_file', saved.ids[1])).data, PNG)
  assert.equal(Buffer.from((await a.call('fav_file', saved.ids[2])).data.split(',')[1], 'base64').toString(), '重點')
  const sent = await a.call('fav_send', saved.ids[2], room, 'f1'); assert.deepEqual([sent.kind, sent.meta.name, sent.sender], ['asset', 'notes.txt', a.id]); assert.equal((await a.call('fav_send', saved.ids[2], room, 'f1')).id, sent.id); await fails(a.call('fav_send', saved.ids[0], room2, 'f2'), 'LINK_FORBIDDEN')
  await c.call('recall', s1.id); const wiped = (await a.call('favs')).favs.find((f) => f.mid === s1.id); assert.deepEqual([wiped.wiped, wiped.body, wiped.live], [true, '', false], '對方撤回，我收藏的內容也清掉'); await fails(a.call('fav_send', saved.ids[0], room, 'f3'), 'LINK_NOT_FOUND')
  const own = await say(a, group, '自己的筆記'); await a.call('fav_save', [own.id]); await a.call('recall', own.id); assert.equal((await a.call('favs')).favs[0].body, '自己的筆記', '自己撤回自己的，收藏還在')
  await a.call('block', c.id); assert.equal((await a.call('favs')).favs.some((f) => f.author === c.id), false, '封鎖期間不顯示'); await fails(a.call('fav_file', saved.ids[1]), 'LINK_NOT_FOUND'); await a.call('unblock', c.id)
  await a.call('leave', group); const kept = (await a.call('favs')).favs.find((f) => f.mid === s2.id); assert.deepEqual([kept.live, kept.has, kept.place], [false, true, '讀書會'], '離開之後副本還在'); assert.equal((await a.call('fav_file', saved.ids[1])).data, PNG); await b.call('invite', group, [a.id])
  assert.equal((await a.call('fav_drop', [saved.ids[1]])).n, 1); assert.equal((await a.call('favs', { type: 'image' })).favs.length, 0); assert.equal((await a.call('fav_drop', [saved.ids[1]], true)).n, 1); assert.equal((await a.call('favs', { type: 'image' })).favs.length, 1, '刪錯可以復原'); assert.equal((await c.call('fav_drop', [saved.ids[1]])).n, 0)
  const a2 = await session(a), x1 = await say(c, group, '兩台同時收藏'); const twin = await Promise.all([a.call('fav_save', [x1.id]), a2.call('fav_save', [x1.id])]); assert.equal(twin[0].ids[0], twin[1].ids[0])
  await run("insert into warmth_link_favs(pid, mid, room, kind, sort, body, said_at) select $1, -i, $2, 'text', 'text', '滿', now() from generate_series(1, 2000) i", a.id, group); await fails(a.call('fav_save', [(await say(c, group, '裝不下了')).id]), 'LINK_LIMIT'); await run('delete from warmth_link_favs where mid < 0')
  ok('收藏：副本離開聊天室還在，撤回就清掉；標籤、搜尋、傳出去、復原、上限')

  // ---------- 書籤 ----------
  await calm(); await run('delete from warmth_link_rate')
  const m1 = await say(c, group, '第一章：海'), m2 = await say(b, group, '第二章：山')
  assert.deepEqual(await a.call('bookmark', m2.id, '  山的部分  ', 3), { on: true, label: '山的部分', mark: 3 }); await a.call('bookmark', m1.id); await b.call('remark', c.id, '小旅')
  assert.deepEqual((await a.call('bookmarks', group)).marks.map((x) => [x.id, x.label, x.mark, x.by]), [[m1.id, '', 0, '旅人'], [m2.id, '山的部分', 3, '藍瀨']]); assert.deepEqual((await b.call('bookmarks', group)).marks, [], '書籤只有自己看得到')
  assert.deepEqual((await a.call('extras', group)).marks, { [m1.id]: 0, [m2.id]: 3 }); await fails(a.call('bookmark', m1.id, '', 9), 'LINK_BAD'); await fails(a.call('bookmark', 999999), 'LINK_FORBIDDEN')
  assert.deepEqual(await a.call('bookmark', m1.id, '', 0, false), { on: false }); await b.call('recall', m2.id); assert.deepEqual((await a.call('bookmarks', group)).marks, [], '撤回之後書籤跟著不見')
  await a.call('bookmark', m1.id); await a.call('leave', group); await fails(a.call('bookmarks', group), 'LINK_FORBIDDEN'); await b.call('invite', group, [a.id]); assert.deepEqual((await a.call('bookmarks', group)).marks, [])
  ok('書籤：名字、六種記號、只有自己看得到')

  // ---------- 合併轉發 ----------
  await calm(); await run('delete from warmth_link_rate'); await run("update warmth_link_members set nick = '海風' where room_id = $1 and user_id = $2", group, c.id)
  const g1 = await say(c, group, '下週三晚上七點'), g2 = await c.call('send', group, 'image', '', { img: PNG, w: 1, h: 1 }, cid()), g3 = await say(b, group, '我帶點心', { reply: g1.id }), g4 = await say(b, group, '說錯了'), g5 = await a.call('send', group, 'redpacket', '', { amount: 100, count: 1, note: '點心錢' }, cid()); await b.call('recall', g4.id)
  await a.call('remark', b.id, '我的秘密備註')
  const bid = uuid(), made = await a.call('bundle_new', bid, group, [g5.id, g3.id, g1.id, g2.id, g4.id, old1.id]); assert.deepEqual([made.title, made.n, made.lines], ['海風、藍瀨等 3 人的聊天記錄', 4, ['海風：下週三晚上七點', '海風：[圖片]', '藍瀨：我帶點心']], '撤回的、別的聊天室的不會被收進去')
  assert.deepEqual(await a.call('bundle_new', bid, group, [g1.id]), made, '重送拿到同一份'); await fails(b.call('bundle_new', bid, group, [g1.id]), 'LINK_BAD'); await fails(a.call('bundle_new', uuid(), group, [g4.id]), 'LINK_NOT_FOUND'); await fails(a.call('bundle_new', uuid(), group, []), 'LINK_BAD'); await fails(a.call('bundle_new', uuid(), room2, [g1.id]), 'LINK_FORBIDDEN')
  await fails(b.call('bundle', bid), 'LINK_NOT_FOUND'); await fails(b.call('send', room, 'card', '', { card: { t: 'bundle', id: bid } }, cid()), 'LINK_NOT_FOUND', '打不開')   // 還沒傳出去，別人拿編號也看不到
  const bc = await a.call('send', room, 'card', '假的', { card: { t: 'bundle', id: bid, title: '假標題' } }, cid()); assert.deepEqual([bc.body, bc.meta.card.title, bc.meta.card.n], ['[聊天記錄] ' + made.title, made.title, 4])
  const got = await b.call('bundle', bid), text = JSON.stringify(got); assert.deepEqual(got.items.map((i) => [got.people[i.by], i.kind, i.text]), [['海風', 'text', '下週三晚上七點'], ['海風', 'image', '[圖片]'], ['藍瀨', 'text', '我帶點心'], ['Haru', 'redpacket', '[紅包]']]); assert.deepEqual(got.items[2].quote, { name: '海風', text: '下週三晚上七點' })
  for (const bad of ['秘密備註', c.id, a.id, 'base64', '點心錢', '說錯了']) assert.equal(text.includes(bad), false, '聊天記錄裡不能有：' + bad)
  assert.equal((await b.call('bundle_pic', bid, 1)).data, PNG); await fails(b.call('bundle_pic', bid, 0), 'LINK_NOT_FOUND'); await fails(c.call('bundle', bid), 'LINK_NOT_FOUND'); await fails(c.call('bundle_pic', bid, 1), 'LINK_NOT_FOUND')
  const LONG = '一個名字很長很長很長很長的人', call = (n) => run('update warmth_link_members set nick = $3 where room_id = $1 and user_id = $2', group, c.id, n); await call(LONG);
  const tall = await a.call('bundle_new', uuid(), group, [g1.id]); assert.deepEqual([tall.title, (await a.call('bundle', tall.id)).people], ['一個名字很長很長很長很…的聊天記錄', [LONG]], '標題收短，裡面是全名'); await call('海風')
  await run('delete from warmth_link_rooms where id = $1', group); assert.equal((await b.call('bundle', bid)).items.length, 4, '原本的聊天室不在了，記錄還是讀得到')
  const nest = async (id, inner) => { const m = await a.call('send', room, 'card', '', { card: { t: 'bundle', id: inner } }, cid()); await a.call('bundle_new', id, room, [m.id]); return id }
  assert.equal((await a.call('bundle_new', uuid(), room, [(await say(a, room, '兩個人')).id, (await say(b, room, '的記錄')).id])).title, 'Haru 與藍瀨的聊天記錄', '中文和英文之間才空一格')
  const n2 = await nest(uuid(), bid), n3 = await nest(uuid(), n2), n4 = await nest(uuid(), n3); await a.call('send', room2ab(), 'card', '', { card: { t: 'bundle', id: n3 } }, cid()).catch(() => {})
  assert.deepEqual((await run('select depth from warmth_link_bundles where id = any($1) order by at', [bid, n2, n3, n4])).map((r) => r.depth), [1, 2, 3, 1]); assert.equal((await a.call('bundle', n3)).items[0].card.id, n2); assert.equal((await a.call('bundle', n4)).items[0].card.id, undefined, '超過三層只留標題')
  const d = await person('路人'), rd = await befriend(a, d); await a.call('send', rd, 'card', '', { card: { t: 'bundle', id: n3 } }, cid()); assert.equal((await d.call('bundle', n3)).n, 1); await fails(d.call('bundle', n2), 'LINK_NOT_FOUND'); assert.equal((await d.call('bundle', n2, [n3])).n, 1, '從外面那份點進去'); assert.equal((await d.call('bundle', bid, [n3, n2])).n, 4); assert.equal((await d.call('bundle_pic', bid, 1, [n3, n2])).data, PNG); await fails(d.call('bundle', n4, [n3]), 'LINK_NOT_FOUND')
  const last = (await d.call('messages', rd)).messages.at(-1); await d.call('fav_save', [last.id]); await d.call('clear', rd); assert.equal((await d.call('bundle', n3)).n, 1, '清空之後，收藏過的還打得開')
  const dfav = (await d.call('favs')).favs[0]; await d.call('fav_drop', [dfav.id]); await fails(d.call('bundle', n3), 'LINK_NOT_FOUND')
  const q1 = await say(b, room, '這句等一下會收回'), q2 = await say(a, room, '我看到了', { reply: q1.id }), qb = await a.call('bundle_new', uuid(), room, [q1.id, q2.id]), qo = await a.call('bundle_new', uuid(), room, [q2.id])
  for (const x of [qb, qo]) await a.call('send', rd, 'card', '', { card: { t: 'bundle', id: x.id } }, cid()); assert.equal((await d.call('bundle', qo.id)).items[0].quote.text, '這句等一下會收回'); await b.call('recall', q1.id)
  const redone = [await d.call('bundle', qb.id), await d.call('bundle', qo.id)]; assert.equal(JSON.stringify([redone, (await d.call('messages', rd)).messages]).includes('等一下會收回'), false, '剛做好的記錄，原本那句撤回就拿掉：那一行、引用它的那一句、卡片上的前三行'); assert.deepEqual(redone.map((x) => x.items.map((i) => i.kind)), [['gone', 'text'], ['text']])
  const same = uuid(), race = await Promise.all([a.call('bundle_new', same, room, [old1.id]), a2.call('bundle_new', same, room, [old1.id])]); assert.deepEqual(race[0], race[1]); assert.equal((await run('select count(*)::int n from warmth_link_bundles where id = $1', same))[0].n, 1)
  function room2ab() { return room2 }   // a 不在 b、c 的聊天室：傳不進去
  ok('合併轉發：只抄看得到的；沒收到的人打不開；三層；原本的聊天室不在也讀得到；剛撤回的會拿掉')

  // ---------- 逐條轉發 ----------
  await calm(); await run('delete from warmth_link_rate')
  const f1 = await say(b, room, '一'), f2 = await b.call('send', room, 'voice', '二', { dur: 2 }, cid()), f3 = await b.call('send', room, 'image', '', { img: PNG, w: 1, h: 1 }, cid()), f4 = await b.call('send', room, 'transfer', '', { amount: 10 }, cid()), f5 = await b.call('send', room, 'card', '', { card: { t: 'person', id: b.id } }, cid())
  const key = uuid(), fw = await a.call('forward', [f3.id, f1.id, f2.id, f4.id, f5.id], rd, key); assert.deepEqual(fw, { sent: 4, skipped: 1 }); assert.deepEqual(await a.call('forward', [f3.id, f1.id, f2.id, f4.id, f5.id], rd, key), fw)
  const after = (await d.call('messages', rd)).messages.slice(-4); assert.deepEqual(after.map((m) => [m.kind, m.body, m.sender]), [['text', '一', a.id], ['text', '二', a.id], ['image', '', a.id], ['card', '[名片] 藍瀨', a.id]], '照原本的順序，只有一份，語音變成文字')
  await fails(a.call('forward', [f4.id], rd, uuid()), 'LINK_BAD'); await fails(c.call('forward', [f1.id], room2, uuid()), 'LINK_BAD'); await fails(a.call('forward', [f1.id], room2, uuid()), 'LINK_FORBIDDEN'); await fails(a.call('forward', [f1.id], rd, 'x'), 'LINK_BAD')
  await d.call('block', a.id); await fails(a.call('forward', [f1.id], rd, uuid()), 'LINK_BLOCKED'); await d.call('unblock', a.id); assert.equal(await befriend(a, d), rd)   // 封鎖會解除好友，加回來才能繼續
  await run('alter table warmth_link_rooms add column if not exists no_forward boolean not null default false'); await run('update warmth_link_rooms set no_forward = true where id = $1', room)
  for (const p of [['forward', [f1.id], room, uuid()], ['fav_save', [f1.id]], ['bundle_new', uuid(), room, [f1.id]]]) await fails(a.call(...p), 'LINK_FORBIDDEN', '不能收藏或轉發'); assert.equal((await a.call('extras', room)).sealed, true); await run('update warmth_link_rooms set no_forward = false')
  ok('逐條轉發：順序、不重複、帶不走的跳過；不可轉發的群組擋得住')

  // ---------- 提醒 ----------
  await calm(); await run('delete from warmth_link_rate')
  const inH = (h) => new Date(Date.now() + h * 3600000).toISOString(), r1 = uuid(), w1 = await say(b, room, '記得帶護照')
  assert.deepEqual(((r) => [r.mid, r.by, r.text, r.state])(await a.call('remind', r1, w1.id, inH(1))), [w1.id, '我的秘密備註', '記得帶護照', 'wait']); await a.call('remind', r1, w1.id, inH(2)); assert.equal((await run('select count(*)::int n from warmth_link_reminders'))[0].n, 1, '同一個編號是改時間')
  await fails(a.call('remind', uuid(), w1.id, inH(-1)), 'LINK_BAD'); await fails(a.call('remind', uuid(), w1.id, inH(24 * 400)), 'LINK_BAD'); await fails(c.call('remind', uuid(), w1.id, inH(1)), 'LINK_FORBIDDEN'); await fails(b.call('remind', r1, w1.id, inH(1)), 'LINK_BAD'); assert.equal((await b.call('remind_drop', [r1])).n, 0)
  assert.equal((await a.call('later_due')).rung.length, 0); await due(r1, 'reminders'); const rang = await a.call('later_due'); assert.deepEqual(rang.rung.map((r) => r.id), [r1]); assert.equal((await a.call('later_due')).rung.length, 1, '還沒按掉就一直在'); await a.call('remind_drop', [r1]); assert.equal((await a.call('later_due')).rung.length, 0)
  const r2 = uuid(); await a.call('remind', r2, w1.id, inH(1)); await b.call('recall', w1.id); assert.equal((await a.call('later_list')).reminders.length, 0, '撤回之後不用提醒了')
  ok('提醒：改時間、響、按掉；撤回就取消')

  // ---------- 定時傳送 ----------
  const later = (p, id, rm, body, at_ = inH(1), meta = {}) => p.call('later_put', id, rm, body, at_, meta), job = async (n = 50) => (await run('select public.warmth_link__later(null, $1) n', n))[0].n, state = async (id) => (await run('select state, why, mid::int, tries from warmth_link_outbox where id = $1', id))[0]
  const o1 = uuid(); await later(a, o1, room, '生日快樂'); await later(a, o1, room, '生日快樂，禮物晚點到', inH(3), { silent: true }); assert.deepEqual((await a.call('later_list')).outbox.map((o) => [o.body, o.silent, o.place, o.state]), [['生日快樂，禮物晚點到', true, '我的秘密備註', 'wait']]); assert.deepEqual((await b.call('later_list')).outbox, [])
  assert.equal(await job(), 0, '時間還沒到'); await fails(later(b, o1, room, '搶編號'), 'LINK_BAD'); await fails(later(c, uuid(), room, '不在這裡'), 'LINK_FORBIDDEN'); await fails(later(a, uuid(), room, '  '), 'LINK_BAD'); await fails(later(a, uuid(), room, '太久以後', inH(24 * 400)), 'LINK_BAD'); await fails(later(a, uuid(), room, '以前', inH(-2)), 'LINK_BAD'); await fails(later(a, uuid(), room, '字'.repeat(2001)), 'LINK_TOO_BIG')
  await run('update warmth_link_members set last_read_id = 0 where room_id = $1 and user_id = $2', room, a.id); await due(o1); const two = await Promise.all([db2(), db2()]); assert.equal(two[0] + two[1], 1, '排程同時跑兩次，只送一則')
  const s = await state(o1), out = (await b.call('messages', room)).messages.filter((m) => m.body === '生日快樂，禮物晚點到'); assert.deepEqual([s.state, out.length, out[0].id, out[0].sender, out[0].meta.silent], ['sent', 1, s.mid, a.id, true]); assert.ok((await a.call('rooms')).rooms.find((r) => r.id === room).unread > 0, '定時送出不會把沒看過的變成已讀'); await fails(later(a, o1, room, '再改'), 'LINK_GONE'); assert.deepEqual(await a.call('later_drop', o1), { gone: true }); assert.deepEqual((await a.call('later_list')).outbox, [])
  const o2 = uuid(); await later(a, o2, room, '取消的'); assert.deepEqual(await b.call('later_drop', o2), { gone: false }); assert.equal((await state(o2)).state, 'wait', '別人取消不了我的'); await a.call('later_drop', o2); assert.equal(await state(o2), undefined)
  const q = await say(b, room, '等等收回'), o3 = uuid(); await later(a, o3, room, '回你這句', inH(1), { reply: q.id }); await b.call('recall', q.id); await due(o3); await job(); assert.deepEqual([(await state(o3)).state, (await a.call('messages', room)).messages.at(-1).reply], ['sent', null], '引用的那句收回了：照樣送，不帶引用')
  const o4 = uuid(), o5 = uuid(), o6 = uuid(), g = (await b.call('group_create', '露營', [a.id, c.id])).room; await later(a, o4, room, '還是朋友嗎'); await later(a, o5, g, '群裡也排一則'); await later(a, o6, rd, '另一個人的不受影響')
  await b.call('unfriend', a.id); await b.call('remove', g, a.id); for (const o of [o4, o5, o6]) await due(o); await job()
  assert.deepEqual([await state(o4), await state(o5)].map((x) => [x.state, x.why]), [['failed', '你們目前無法傳訊息'], ['failed', '你不在這個聊天裡']]); assert.equal((await state(o6)).state, 'sent'); assert.equal((await a.call('later_due')).failed.length, 2, '作者看得到沒送出去和原因')
  await fails(later(a, o4, room, '再試一次'), 'LINK_NOT_FRIEND'); await befriend(a, b); await later(a, o4, room, '又是朋友了'); assert.deepEqual([(await state(o4)).state, (await state(o4)).why], ['wait', '']); await b.call('block', a.id); await due(o4); await job(); assert.deepEqual([(await state(o4)).state], ['failed'], '送的那一刻被封鎖'); await b.call('unblock', a.id); await a.call('later_drop', o4); await a.call('later_drop', o5)
  const o7 = uuid(); await later(a, o7, rd, '打開程式才送'); await due(o7); const hand = await a.call('later_due'); assert.deepEqual([hand.cron, hand.failed.length, (await state(o7)).state], [false, 0, 'sent'], '沒有排程：本人打開的時候補送')
  await calm(); const many = Array.from({ length: 33 }, () => uuid()); await run('delete from warmth_link_rate'); for (const id of many) await later(a, id, rd, '一次很多'); await run("update warmth_link_outbox set due = now() where state = 'wait'"); await job(100); const left = (await run("select count(*)::int n, min(tries) t from warmth_link_outbox where state = 'wait'"))[0]; assert.deepEqual([left.n, left.t], [3, 1], '每分鐘 30 則的限制照樣算，剩下的下一分鐘再送'); await calm(); await job(100); assert.equal((await run("select count(*)::int n from warmth_link_outbox where state = 'wait'"))[0].n, 0)
  await run("insert into warmth_link_outbox(id, pid, room, body, due) select gen_random_uuid(), $1, $2, '滿', now() + interval '1 day' from generate_series(1, 100)", a.id, rd); await fails(later(a, uuid(), rd, '第 101 則'), 'LINK_LIMIT'); await run("delete from warmth_link_outbox where state = 'wait'")
  // 本人正在送別的（握著自己的鎖）：排程不等，留到下一分鐘
  const o8 = uuid(); await later(a, o8, rd, '等一下再送'); await due(o8); const hold = await session(a); await hold.c.query('reset role'); await hold.c.query('begin'); await hold.c.query('select pg_advisory_xact_lock(hashtextextended($1::text, 1))', [a.id]); const t0 = Date.now(); assert.equal(await job(), 0); assert.ok(Date.now() - t0 < 2000); assert.equal((await state(o8)).state, 'wait'); await hold.c.query('rollback'); assert.equal(await job(), 1)
  ok('定時傳送：同時跑兩次只送一則；解除好友、移出群組、被封鎖都說得出原因；不搶鎖；沒有排程就打開程式時補送')
  async function db2() { const x = await session(a); await x.c.query('reset role'); return (await x.c.query('select public.warmth_link__later(null, 50) n')).rows[0].n }

  // ---------- 頻道：跟一般的聊天室一樣好用，看不到的頻道什麼都拿不到 ----------
  await calm(); await run('delete from warmth_link_rate'); await befriend(d, c); await befriend(d, b); const run1 = (await d.call('group_create', '河堤慢跑', [b.id, c.id])).room
  const way = uuid(), board = uuid(), staff = uuid(); await d.call('channel_save', run1, way, { name: '路線' }); await d.call('channel_save', run1, board, { name: '公布欄', kind: 'news' }); await d.call('channel_save', run1, staff, { name: '幹部', open: false })
  const dark = await say(b, way, '橋下那一段晚上沒有燈'), inside = await say(d, staff, '橋下的保險還沒談好'), reply = await say(d, way, '那改走上面', { reply: dark.id })
  assert.deepEqual((await c.call('seek', null, '橋下')).rooms.map((r) => [r.room, r.name, r.hits.map((x) => x.id)]), [[way, '河堤慢跑 #路線', [dark.id]]], '寫得出是哪一個群的哪一個頻道'); await fails(c.call('seek', staff, '橋下'), 'LINK_FORBIDDEN'); await fails(c.call('around', staff, inside.id), 'LINK_FORBIDDEN'); await fails(c.call('fav_save', [inside.id]), 'LINK_NOT_FOUND')
  await c.call('bookmark', dark.id, '沒有燈', 2); await c.call('fav_save', [dark.id]); assert.equal((await c.call('favs')).favs.find((f) => f.mid === dark.id).place, '河堤慢跑 #路線'); assert.deepEqual((await c.call('thread', way, dark.id)).replies.map((m) => m.id), [reply.id])
  const pack = await c.call('bundle_new', uuid(), way, [dark.id, reply.id]); assert.equal(pack.n, 2); await c.call('forward', [dark.id], run1, uuid()); assert.equal((await d.call('messages', run1)).messages.at(-1).body, '橋下那一段晚上沒有燈'); await fails(c.call('forward', [dark.id], board, uuid()), 'LINK_MUTED')
  const p1 = uuid(), p2 = uuid(), wake = uuid(); await later(c, p1, way, '我帶頭燈'); await due(p1); await job(); assert.deepEqual([(await state(p1)).state, (await d.call('messages', way)).messages.at(-1).body], ['sent', '我帶頭燈']); await later(c, p2, way, '走了之後才到的'); await c.call('remind', wake, dark.id, inH(1))
  assert.deepEqual((await c.call('later_list')).outbox.map((o) => o.place), ['河堤慢跑 #路線']); await d.call('remove', run1, c.id); await due(p2); await due(wake, 'reminders'); await job(); assert.deepEqual([(await state(p2)).state, (await state(p2)).why], ['failed', '你不在這個聊天裡'])
  assert.deepEqual([(await c.call('seek', null, '橋下')).rooms, (await c.call('later_due')).rung], [[], []], '離開之後找不到，也不再提醒'); assert.equal((await c.call('favs')).favs.find((f) => f.mid === dark.id).body, '橋下那一段晚上沒有燈', '收藏的那一份還在'); await fails(c.call('bookmarks', way), 'LINK_FORBIDDEN')
  ok('頻道：搜尋、書籤、收藏、訊息串、轉發、定時都能用；進不去的頻道和離開之後什麼都找不到')

  // ---------- @、打掃、不能從瀏覽器叫 ----------
  await calm(); await b.call('invite', g, [a.id]).catch(() => {}); const g9 = (await b.call('group_create', '夜跑團', [c.id])).room
  const men = await b.call('send', g9, 'text', '@旅人 @路人 今晚跑嗎', { mentions: [c.id, d.id, b.id, 'all'] }, cid()); assert.deepEqual(men.meta.mentions.sort(), [c.id, 'all'].sort(), '只留真的在群裡的；所有人要有權限'); assert.deepEqual((await c.call('send', g9, 'text', '@所有人', { mentions: ['all'] }, cid())).meta.mentions, undefined)
  await run("update warmth_link_copies set at = now() - interval '3 days'"); await run("update warmth_link_bundles set at = now() - interval '3 days'"); const before = (await run('select count(*)::int n from warmth_link_bundles'))[0].n; await run('select public.warmth_link__extras_sweep()')
  assert.ok((await run('select count(*)::int n from warmth_link_bundles'))[0].n < before, '沒人看得到的聊天記錄會清掉'); assert.equal((await a.call('bundle', bid)).items.length, 4, '還有人看得到的留著'); assert.equal((await a.call('bundle_pic', bid, 1)).data, PNG)
  await run('delete from auth.users where id = $1', a.uid); assert.deepEqual((await run("select (select count(*) from warmth_link_favs where pid = $1)::int f, (select count(*) from warmth_link_outbox where pid = $1)::int o, (select count(*) from warmth_link_bookmarks where pid = $1)::int b", a.id))[0], { f: 0, o: 0, b: 0 }, '帳號刪掉，自己的收藏、書籤、定時訊息都一起刪掉')
  for (const fn of ['warmth_link__later', 'warmth_link__fav', 'warmth_link__bundle_open', 'warmth_link__copy_url', 'warmth_link__seek', 'warmth_link__card_bundle', 'warmth_link__extras_sweep'])
    assert.equal((await run("select bool_or(has_function_privilege(r, p.oid, 'execute')) v from pg_proc p, unnest(array['anon','authenticated','service_role']) r where proname=$1", fn))[0].v, false, fn)
  ok('@ 只算群裡的人；打掃不會清掉還有人看得到的；內部函式不能從瀏覽器叫')
})

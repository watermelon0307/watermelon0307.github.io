// 真人聊天進階：卡片、靜音、撤回、訊息串、轉發、收藏、書籤、提醒、定時、查找、已讀回執、推播。
// 用真的 PostgreSQL，每個人各自的連線。
import { strict as assert } from 'node:assert'
import { randomUUID as uuid } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270405_warmth_link_chat.sql', async ({ db, person, load }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await db.query(`create table public.warmth_push_subs(user_id uuid);
    create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text not null,
      body text not null, url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  await load()
  await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const one = async (sql, ...v) => (await run(sql, ...v))[0]?.v
  const a = await person('Haru'), b = await person('藍瀨'), c = await person('旅人'), d = await person('小禾')
  const befriend = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const room = await befriend(a, b), other = await befriend(b, c), ad = await befriend(a, d)
  let seq = 0; const say = (p, r, text, meta = {}) => p.call('send', r, 'text', text, meta, 's' + ++seq)
  const ago = (p, mins = 3) => run(`update warmth_link_messages set created_at = created_at - make_interval(mins => $2) where sender_id = $1`, p.id, mins)   // 每分鐘 30 則的上限
  const alarms = (p) => run('select id, title, body, url, cancelled_at from warmth_push_queue where user_id = $1 order by due_at', p.uid)

  // ---------- 名片 ----------
  const m = await b.call('send', room, 'card', '這裡寫什麼都不算', { card: { t: 'person', id: c.id, name: '假名字' } }, 'k1')
  assert.equal(m.kind, 'card')
  assert.deepEqual([m.meta.card.t, m.meta.card.id, m.meta.card.name], ['person', c.id, '旅人'], '名字由伺服器查，不信客戶端')
  assert.equal(m.body, '[名片] 旅人', '舊版看得到是誰的名片')
  assert.equal((await b.call('send', room, 'card', '', { card: { t: 'person', id: c.id } }, 'k1')).id, m.id, '重送不會變兩則')
  await fails(a.call('send', room, 'card', '', { card: { t: 'person', id: c.id } }, 'k2'), 'LINK_FORBIDDEN')
  await fails(a.call('send', room, 'card', '', { card: { t: 'nothing' } }, 'k3'), 'LINK_BAD')
  await fails(a.call('send', room, 'card', '', { card: { t: "x'; drop" } }, 'k4'), 'LINK_BAD')
  await fails(a.call('send', room, 'card', '', {}, 'k5'), 'LINK_BAD')
  ok('名片卡片：只能推薦自己或好友，名字由伺服器查')
  const who = (await run('select last_kind, last_text from warmth_link_rooms where id=$1', room))[0]
  assert.deepEqual([who.last_kind, who.last_text], ['card', '[名片] 旅人'])
  await b.call('recall', m.id)
  assert.equal((await run('select recalled_at is not null r, body, meta from warmth_link_messages where id=$1', m.id))[0].r, true)
  ok('卡片可以撤回，內容一起清掉')

  // ---------- 靜音傳送、推播 ----------
  await run('insert into warmth_push_subs select user_id from warmth_link_profiles')
  await a.call('read', room)
  await say(b, room, '晚點看', { silent: true }); assert.equal((await alarms(a)).length, 0, '靜音傳送不推播')
  const loud = await say(b, room, '在嗎'); assert.equal(loud.meta.silent, undefined)
  let q = await alarms(a); assert.deepEqual([q.length, q[0].title, q[0].body, q[0].url], [1, '藍瀨', '傳了一則訊息', '/link/room/' + room]); assert.ok(!JSON.stringify(q).includes('在嗎'), '推播不放內容')
  await a.call('read', room, loud.id); assert.ok((await alarms(a))[0].cancelled_at, '看過就收回')
  await a.call('room_update', room, JSON.stringify({ muted: true })); await say(b, room, '免打擾的時候'); assert.ok((await alarms(a))[0].cancelled_at, '免打擾不推播')
  await a.call('friend_set', b.id, { special: true }); await say(b, room, '特別關注'); assert.equal((await alarms(a))[0].cancelled_at, null, '特別關注的人就算免打擾也通知')
  await a.call('friend_set', b.id, { special: false }); await a.call('room_update', room, JSON.stringify({ muted: false })); await a.call('read', room)
  await fails(c.call('send', room, 'text', '我不在這裡', {}, 'l3'), 'LINK_')
  ok('靜音傳送、免打擾不推播；特別關注例外；看過就收回；推播不放內容')

  // ---------- App 開著時的提示 ----------
  let news = await a.call('news'); assert.deepEqual(news.items, []); const mark = news.last
  await say(b, room, '安靜', { silent: true }); assert.deepEqual((await a.call('news', mark)).items, [])
  const ding = await say(b, room, '叮'); news = await a.call('news', mark)
  assert.deepEqual([news.items.length, news.items[0].from, news.items[0].text, news.items[0].title, news.last], [1, b.id, '叮', '藍瀨', ding.id])
  assert.deepEqual((await b.call('news', mark)).items, [], '自己說的不響'); assert.deepEqual((await c.call('news', mark)).items, [])
  await a.call('read', room, ding.id); assert.deepEqual((await a.call('news', mark)).items, [], '看過的不響')
  // 圖示上的數字跟提示一起回來；隱藏的聊天不算、不響，好友在群裡說話照舊
  const beep = await say(b, room, '嗶'); news = await a.call('news', ding.id); assert.deepEqual([news.unread, news.requests, news.items.length, news.items[0].call], [1, 0, 1, null]); assert.ok(Math.abs(Date.parse(news.now) - Date.now()) < 60000)
  await run('update warmth_link_friends set hidden = true where user_id=$1 and friend_id=$2', a.id, b.id)
  assert.deepEqual([(await a.call('news', ding.id)).items.length, (await a.call('badge')).unread], [0, 0], '隱藏的好友不響也不算')
  const trio = (await a.call('group_create', '三個人', [b.id, d.id])).room, hum = await say(b, trio, '群裡說話'); assert.deepEqual((await a.call('news', beep.id)).items.map((x) => [x.id, x.group, x.title]), [[hum.id, true, '三個人']], '隱藏私聊不影響群')
  await a.call('pref_set', 'rooms.hidden', { [trio]: { m: false } }, new Date().toISOString()); assert.deepEqual([(await a.call('news', beep.id)).items.length, (await a.call('badge')).unread], [0, 0], '隱藏的群也一樣')
  await a.call('pref_set', 'rooms.hidden', null, new Date().toISOString()); await run('update warmth_link_friends set hidden = false where user_id=$1 and friend_id=$2', a.id, b.id); assert.equal((await a.call('badge')).unread, 2)
  // 剛成為好友、剛到的申請也在同一次回來；一分鐘以前的只算進數字，別人的看不到
  await run('update warmth_link_friends set created_at = now()'); news = await a.call('news', 0)
  assert.deepEqual(news.pals.map((x) => [x.id, x.asked, x.room]).sort(), [[b.id, true, room], [d.id, true, ad]].sort()); assert.deepEqual((await d.call('news', 0)).pals.map((x) => [x.id, x.asked]), [[a.id, false]], '被加的那一邊不說「通過了」')
  await c.call('request', d.code, '我是旅人'); assert.deepEqual((await d.call('news', 0)).asks.map((x) => [x.name, x.text]), [['旅人', '我是旅人']]); assert.deepEqual([(await a.call('news', 0)).asks, (await c.call('news', 0)).asks], [[], []], '別人的申請看不到')
  await run("update warmth_link_requests set created_at = created_at - interval '2 minutes' where to_id = $1 and status = 'pending'", d.id); await run("update warmth_link_friends set created_at = created_at - interval '2 minutes'")
  news = await d.call('news', 0); assert.deepEqual([news.asks, news.pals, news.requests], [[], [], 1], '舊的只算進數字'); await run("delete from warmth_link_requests where to_id = $1 and status = 'pending'", d.id)
  // 還在等人接的語音通話
  const ring = await b.call('create_activity', room, 'voicecall', 'call1'); assert.equal((await a.call('news', hum.id)).items[0].call, 'voicecall'); await a.call('call', ring.meta.activity, 'end'); assert.equal((await a.call('news', hum.id)).items[0].call, null, '掛掉了就不用再響')
  await a.call('leave', trio); await a.call('read', room, ring.id); assert.equal((await a.call('badge')).unread, 0)
  ok('App 開著時的提示跟推播同一條規則')

  // ---------- 已讀回執 ----------
  const seen = async (p) => { const r = await p.call('messages', room, null, null, 5); return [r.seen, r.delivered] }
  const mine = await say(b, room, '看得到我讀了嗎'); await a.call('read', room, mine.id)
  assert.deepEqual(await seen(b), [mine.id, mine.id])
  await a.call('privacy', { receipts: false })
  assert.deepEqual(await seen(b), [0, mine.id], '關掉之後對方只看得到已送達')
  const back = await say(a, room, '我也看不到你的'); await b.call('read', room, back.id); assert.equal((await seen(a))[0], 0, '互相：關掉的人也看不到別人的')
  assert.equal((await a.call('messages', room, null, null, 5)).read, back.id, '自己讀到哪裡照樣前進'); assert.equal((await a.call('rooms')).rooms.find((r) => r.id === room).unread, 0)
  const pulse = async (p) => (await run('select rev::int v, topic from warmth_friend_pulse where pid=$1', p.id))[0]
  const more = await say(b, room, '再一則'); const before = await pulse(b); await a.call('read', room, more.id); assert.equal((await pulse(b)).v, before.v, '關掉的人看了，對方連「有變」都收不到')
  await a.call('privacy', { receipts: true }); assert.equal((await seen(b))[0], more.id)
  ok('已讀回執可以關，互相看不到，不影響自己的未讀')

  // ---------- 訊息串 ----------
  await ago(a); await ago(b)
  const root = await say(a, room, '禮拜六去哪裡？'); assert.equal(root.thread, undefined)
  const t = await b.call('thread', root.id); assert.equal(t.of, root.id); assert.equal(t.root.body, '禮拜六去哪裡？'); assert.equal((await a.call('thread', root.id)).id, t.id, '兩個人打開的是同一串')
  assert.equal((await a.call('messages', room, root.id - 1)).messages[0].thread, undefined, '沒有人回之前看不到')
  const revOf = async () => Number(await one('select rev v from warmth_link_rooms where id=$1', room)); const rev0 = await revOf(), last0 = await one('select last_id v from warmth_link_rooms where id=$1', room)
  await run('delete from warmth_push_queue')
  const r1 = await say(b, t.id, '海邊好不好'), r2 = await say(a, t.id, '好啊', { reply: r1.id }); assert.equal(r2.reply, r1.id)
  const main = (await a.call('messages', room)).messages, head = main.find((x) => x.id === root.id)
  assert.deepEqual([head.thread.id, head.thread.n, head.thread.who], [t.id, 2, [a.id, b.id]]); assert.ok(!main.some((x) => x.id === r1.id), '主聊天室裡沒有訊息串的話')
  assert.deepEqual((await a.call('changes', room, [root.id]))[root.id].thread.n, 2); assert.ok(await revOf() > rev0); assert.equal(await one('select last_id v from warmth_link_rooms where id=$1', room), last0)
  assert.deepEqual((await alarms(a)).map((x) => [x.body, x.url]), [['在訊息串回覆你', '/link/room/' + room + '/' + t.id]])
  const row = async (p) => (await p.call('rooms')).rooms
  assert.ok(!(await row(a)).some((x) => x.id === t.id || x.kind === 'thread'), '訊息串不會出現在聊天列表'); assert.equal((await row(b)).find((x) => x.id === room).last.text, '[訊息串] 好啊')
  assert.equal((await row(b)).find((x) => x.id === room).unread, 2, '一則主聊天室＋一則訊息串'); await b.call('read', room, root.id); assert.equal((await row(b)).find((x) => x.id === room).unread, 1)
  assert.deepEqual((await b.call('mine', room)).threads, [{ id: t.id, of: root.id, unread: 1 }]); await b.call('read', t.id, r2.id); assert.deepEqual((await b.call('mine', room)).threads, []); assert.equal((await row(b)).find((x) => x.id === room).unread, 0)
  for (const [fn, ...x] of [['thread', root.id], ['messages', t.id], ['read', t.id], ['send', t.id, 'text', '偷看', {}, 'x'], ['changes', t.id, [r1.id]], ['mine', t.id], ['threads', room], ['follow', t.id, true]]) await fails(c.call(fn, ...x), 'LINK_FORBIDDEN')
  for (const [fn, ...x] of [['room', t.id], ['clear', t.id], ['history', t.id], ['ai', t.id], ['guest_set', t.id, 'k', '名字']]) await assert.rejects(a.call(fn, ...x), undefined, fn + '：別的功能碰不到訊息串')
  await fails(a.call('thread', r1.id), 'LINK_BAD'); await fails(a.call('send', t.id, 'redpacket', '', { amount: 10, count: 1 }, 'x2'), 'LINK_BAD'); await fails(a.call('send', t.id, 'text', 'x', { reply: root.id }, 'x3'), 'LINK_FORBIDDEN')
  await a.call('react', r1.id, '👍'); assert.equal((await b.call('messages', t.id)).messages[0].reactions[0].emoji, '👍')
  await a.call('recall', r2.id); assert.equal((await a.call('changes', room, [root.id]))[root.id].thread.n, 1, '撤回一則，數字跟著少')
  assert.equal((await a.call('threads', room))[0].root.text, '禮拜六去哪裡？'); assert.equal((await a.call('threads', room))[0].last.text, 'Haru 撤回了一則訊息')
  const third = await say(b, t.id, '那改天'); await a.call('read', room); assert.equal((await row(a)).find((x) => x.id === room).unread, 0, '整個標成已讀，訊息串也算')
  await b.call('clear', room); assert.deepEqual([(await b.call('messages', t.id)).messages.length, (await b.call('messages', room)).messages.length], [0, 0], '清空聊天記錄連訊息串一起'); assert.equal((await a.call('messages', t.id)).messages.some((x) => x.id === third.id), true)
  ok('訊息串：同一串、有自己的未讀和推播、列表看不到、外人和其他功能碰不到、清空一起清')
  // 群組：只有參與的人收到通知；後來進來的人看不到之前的話
  await ago(a); await ago(b)
  const g = (await a.call('group_create', '海邊小隊', [b.id, d.id])).room
  const ask = await say(a, g, '誰開車？'), gt = await b.call('thread', ask.id); await run('delete from warmth_push_queue'); const drive = await say(b, gt.id, '我可以')
  assert.deepEqual([(await alarms(a)).length, (await alarms(d)).length], [1, 0], '沒在跟的人不通知'); await say(d, gt.id, '我也可以'); assert.equal((await d.call('thread', null, gt.id)).follow, true)
  await d.call('follow', gt.id, false); await run('delete from warmth_push_queue'); await say(b, gt.id, '那就小禾開'); assert.equal((await alarms(d)).length, 0, '取消追蹤就不再通知')
  await b.call('room_update', g, { muted: false }); await befriend(a, c); await a.call('invite', g, [c.id]); assert.deepEqual((await c.call('messages', gt.id)).messages, [], '後來進來的人看不到之前的訊息串')
  await say(b, gt.id, '歡迎'); assert.equal((await c.call('messages', gt.id)).messages.length, 1); await d.call('leave', g); await fails(d.call('messages', gt.id), 'LINK_FORBIDDEN'); void drive
  ok('群裡的訊息串：回過話的人才通知、可以取消、後來的人看不到之前的、離開就看不到')

  // ---------- 轉發 ----------
  await ago(a, 5); await ago(b, 5); await ago(d, 5)
  const pic = 'data:image/png;base64,' + Buffer.from('a picture of the sea').toString('base64'), thumb = 'data:image/webp;base64,' + Buffer.from('tiny').toString('base64')
  const photo = await a.call('send', g, 'image', '', { img: pic, w: 40, h: 30, thumb }, 'p1'), file = await b.call('send', g, 'asset', '', { name: '行程.pdf', mime: 'application/pdf', data: Buffer.from('%PDF hello').toString('base64') }, 'p2')
  assert.equal(photo.meta.thumb, undefined, '小圖另外放，訊息不變重')
  // 空間上限寫在表裡：一個人傳過的檔案滿了先擋新的，撤回就空出來；整個資料庫快滿時不收圖片和檔案，文字照常
  await run(`update warmth_link_limits set mb = 1 where name = 'chat'`)
  const big = (n) => ({ name: n + '.zip', mime: 'application/zip', data: Buffer.alloc(700000, 7).toString('base64') }), first = await c.call('send', other, 'asset', '', big('一'), 'full1')
  await fails(c.call('send', other, 'asset', '', big('二'), 'full2'), 'LINK_LIMIT: 你在聊天裡傳過的檔案滿了（1 MB）'); await c.call('recall', first.id); await c.call('send', other, 'asset', '', big('三'), 'full3')
  await run(`update warmth_link_limits set mb = 120 where name = 'chat'`); await run(`update warmth_link_limits set mb = 1 where name = 'database'`)
  await fails(c.call('send', other, 'image', '', { img: pic, w: 4, h: 3 }, 'full4'), 'LINK_FULL'); await fails(c.call('send', other, 'asset', '', big('四'), 'full5'), 'LINK_FULL'); await say(c, other, '文字還是傳得出去')
  await run(`update warmth_link_limits set mb = 400 where name = 'database'`); ok('檔案空間：每個人有上限、撤回就空出來；資料庫快滿時只停圖片和檔案')
  const pack = await a.call('send', g, 'redpacket', '', { amount: 30, count: 2 }, 'p3')
  await fails(a.call('forward', [ask.id, pack.id], [ad], true).then((r) => { throw new Error(r.rooms[0].code) }), 'LINK_BAD')
  let f = await a.call('forward', [ask.id, photo.id, file.id], [ad, room], false, '看這裡', 'f1'); assert.deepEqual(f.rooms.map((x) => x.ok), [true, true]); assert.equal(f.n, 2)
  let got = (await d.call('messages', ad)).messages.slice(-4); assert.deepEqual(got.map((x) => [x.kind, x.sender]), [['text', a.id], ['image', a.id], ['asset', a.id], ['text', a.id]]); assert.equal(got[1].meta.img, pic)
  assert.equal(Buffer.from((await d.call('asset', got[2].id)).data, 'base64').toString(), '%PDF hello'); assert.ok(!JSON.stringify(got).includes('海邊小隊'), '不帶出原本的聊天室')
  assert.equal((await a.call('forward', [ask.id, photo.id, file.id], [ad, room], false, '看這裡', 'f1')).n, 2); assert.equal((await d.call('messages', ad)).messages.at(-1).id, got[3].id, '重送不會變兩份')
  f = await a.call('forward', [ask.id, photo.id, file.id, drive.id], [ad], true, '', 'f2'); assert.equal(f.n, 1); got = (await d.call('messages', ad)).messages.at(-1)
  assert.deepEqual([got.kind, got.meta.card.t, got.meta.card.title, got.meta.card.n], ['card', 'merge', 'Haru和藍瀨的聊天記錄', 4]); assert.deepEqual(got.meta.card.lines, ['Haru：誰開車？', '藍瀨：我可以', 'Haru：[圖片]', '藍瀨：[檔案] 行程.pdf'])
  assert.ok(!JSON.stringify(got).includes('海邊小隊'))
  let pages = await d.call('bundle', got.id); assert.deepEqual(pages.rows.map((x) => [x.kind, x.name, x.body]), [['text', 'Haru', '誰開車？'], ['text', '藍瀨', '我可以'], ['image', 'Haru', ''], ['asset', '藍瀨', '']]); assert.ok(!JSON.stringify(pages).includes(a.id) && !JSON.stringify(pages).includes('data:image'), '不帶編號、圖片另外拿')
  assert.equal(Buffer.from((await d.call('bundle_file', got.id, 3)).data, 'base64').toString(), 'a picture of the sea'); await fails(d.call('bundle_file', got.id, 1), 'LINK_NOT_FOUND')
  await fails(c.call('bundle', got.id), 'LINK_FORBIDDEN')
  await b.call('recall', file.id); assert.equal(Buffer.from((await d.call('bundle_file', got.id, 4)).data, 'base64').toString(), '%PDF hello', '抄下來的不受收回影響')
  const da = await say(d, ad, '收到'); f = await d.call('forward', [got.id, da.id], [ad], true, '', 'f3'); const outer = (await a.call('messages', ad)).messages.at(-1), inner = (await a.call('bundle', outer.id)).rows[0]
  assert.equal(inner.kind, 'card'); assert.equal(inner.child, got.meta.card.id); assert.equal((await a.call('bundle', outer.id, [inner.child])).rows.length, 4); await fails(a.call('bundle', outer.id, [uuid()]), 'LINK_NOT_FOUND')
  await fails(d.call('forward', [ask.id], [ad], true, '', 'f4').then((r) => { if (!r.n) throw new Error(r.rooms[0].code) }), 'LINK_FORBIDDEN')
  f = await a.call('forward', [ask.id], [ad, other], false, '', 'f5'); assert.deepEqual(f.rooms.map((x) => x.ok).sort(), [false, true]); assert.equal(f.rooms.find((x) => !x.ok).code, 'LINK_FORBIDDEN')
  await fails(a.call('forward', Array.from({ length: 31 }, () => ask.id).map((x, i) => x + i), [ad], false), 'LINK_RATE'); await fails(a.call('forward', [], [ad]), 'LINK_BAD')
  ok('轉發：逐條、合併、裡面還有一包、重送不重複、失敗的各自說原因、不帶出聊天室名稱')

  // ---------- 收藏 ----------
  await ago(a, 5); await ago(d, 5)
  const lost = await say(d, ad, '等一下會收回'), url = await say(d, ad, '看這個 https://example.com/a 很好笑')
  await a.call('favorite', [lost.id, url.id, photo.id]); await a.call('favorite', [url.id], true, '旅行用'); await a.call('manage', ask.id, 'save')
  let fav = await a.call('favorites'); assert.deepEqual(fav.rows.map((x) => x.id), [ask.id, photo.id, url.id, lost.id]); assert.deepEqual([fav.rows[2].note, fav.rows[2].place, fav.rows[0].place], ['旅行用', '小禾', '海邊小隊'])
  assert.equal(fav.rows[1].thumb, thumb); assert.ok(!JSON.stringify(fav).includes(pic))
  await d.call('recall', lost.id); fav = await a.call('favorites'); assert.deepEqual([fav.rows[3].gone, fav.rows[3].text], ['recalled', undefined]); assert.ok(!JSON.stringify(fav).includes('等一下會收回'))
  assert.deepEqual((await a.call('favorites', 'link')).rows.map((x) => x.id), [url.id]); assert.deepEqual((await a.call('favorites', 'photo')).rows.map((x) => x.id), [photo.id]); assert.deepEqual((await a.call('favorites', 'all', '旅行')).rows.map((x) => x.id), [url.id])
  assert.equal((await a.call('favorites', 'all', '', null, 2)).more, true); assert.deepEqual((await a.call('favorites', 'all', '', fav.rows[1].seq, 2)).rows.map((x) => x.id), [url.id, lost.id])
  assert.equal((await a.call('favorite', [lost.id], false)).n, 1); await fails(c.call('favorite', [url.id]), 'LINK_FORBIDDEN'); assert.deepEqual((await b.call('favorites')).rows, [])
  assert.deepEqual((await a.call('saved', ad)).map((x) => x.id), [url.id], '舊的單一聊天室收藏還在')
  ok('收藏：跨聊天室、分類、搜尋、備註；收回之後只剩一列說明')

  // ---------- 書籤 ----------
  const tp = await a.call('topic', null, '旅行'); assert.equal((await a.call('topic', null, '旅行')).id, tp.id); const tp2 = await a.call('topic', null, '好笑的'); await fails(a.call('topic', tp2.id, '旅行'), 'LINK_BAD')
  await a.call('bookmark', url.id, tp.id, '交通'); await a.call('bookmark', r1.id, tp2.id); await fails(b.call('bookmark', r1.id, tp.id), 'LINK_FORBIDDEN'); await fails(d.call('bookmark', url.id, tp.id), 'LINK_NOT_FOUND')
  let bm = await a.call('bookmarks', room); assert.deepEqual([bm.topics.map((x) => x.name), bm.rows.map((x) => [x.id, x.topic, x.thread, x.of])], [['旅行', '好笑的'], [[r1.id, tp2.id, t.id, root.id]]])
  assert.deepEqual((await a.call('bookmarks')).rows.map((x) => x.id), [url.id, r1.id]); assert.deepEqual((await a.call('mine', ad)).books, { [url.id]: tp.id })
  await a.call('topic', tp2.id, null, null, true); assert.equal((await a.call('bookmarks', room)).rows[0].topic, null, '刪掉主題，書籤還在'); await a.call('bookmark', r1.id, null, null, false); assert.equal((await a.call('bookmarks', room)).rows.length, 0)
  assert.deepEqual((await b.call('bookmarks')), { topics: [], rows: [] })
  ok('書籤：主題只屬於自己，訊息串裡的也能加，刪主題不會刪書籤')

  // ---------- 提醒 ----------
  const soon = (ms) => new Date(Date.now() + ms)
  await a.call('remind', url.id, soon(3600e3)); await a.call('remind', url.id, soon(7200e3)); assert.equal((await a.call('reminders')).length, 1, '同一則改時間，不是多一個')
  await fails(a.call('remind', url.id, soon(-1000)), 'LINK_BAD'); await fails(c.call('remind', url.id, soon(3600e3)), 'LINK_FORBIDDEN')
  await run('delete from warmth_push_queue'); assert.equal((await one('select public.warmth_link__chat_tick() v')).rang, 0); await run("update warmth_link_reminders set due = now() - interval '1 second'")
  assert.equal((await one('select public.warmth_link__chat_tick() v')).rang, 1); assert.equal((await one('select public.warmth_link__chat_tick() v')).rang, 0); q = await alarms(a); assert.deepEqual([q.length, q[0].title, q[0].url], [1, '訊息提醒', '/link/room/' + ad]); assert.ok(!JSON.stringify(q).includes('好笑'))
  let my = await a.call('mine', ad); assert.deepEqual([my.reminds.length, my.reminds[0].state, my.reminds[0].mid, my.reminds[0].who], [1, 'due', url.id, '小禾']); await a.call('remind', url.id); assert.deepEqual((await a.call('mine', ad)).reminds, [])
  ok('提醒：到時間推播一次，聊天裡只有自己看得到，看過就收')

  // ---------- 定時 ----------
  const tick = () => one('select public.warmth_link__chat_tick() v'), due = (id) => run("update warmth_link_later set run_at = now() - interval '1 second' where id = $1", id)
  const l1 = uuid(), l2 = uuid(), l3 = uuid()
  await a.call('later_set', l1, ad, '生日快樂', soon(3600e3), { silent: true }); await a.call('later_set', l1, ad, '生日快樂！', soon(7200e3), { silent: true }); assert.equal((await a.call('later', ad)).length, 1)
  await fails(a.call('later_set', l2, ad, '過去的', soon(-5000)), 'LINK_BAD'); await fails(a.call('later_set', l2, other, '不在裡面', soon(3600e3)), 'LINK_FORBIDDEN'); await fails(d.call('later_set', l1, ad, '改別人的', soon(3600e3)), 'LINK_NOT_FOUND'); assert.equal((await d.call('later_drop', l1)).gone, false)
  await a.call('read', ad); await say(d, ad, '還沒看的'); await due(l1); assert.deepEqual(await tick(), { sent: 1, fail: 0, rang: 0 }); assert.deepEqual(await tick(), { sent: 0, fail: 0, rang: 0 })
  got = (await d.call('messages', ad)).messages.at(-1); assert.deepEqual([got.body, got.sender, got.meta], ['生日快樂！', a.id, { silent: true }]); assert.deepEqual(await a.call('later', ad), []); assert.equal((await a.call('rooms')).rooms.find((x) => x.id === ad).unread, 1, '定時送出不會順便把別人的話標成已讀')
  await a.call('later_set', l2, room, '我們還是朋友嗎', soon(3600e3)); await a.call('later_set', l3, t.id, '串裡也可以', soon(3600e3)); await b.call('block', a.id); await run('delete from warmth_push_queue'); await due(l2); await due(l3)
  assert.equal((await tick()).fail, 2); my = await a.call('later', room); assert.deepEqual([my[0].state, my[0].why], ['fail', '你們目前無法傳訊息']); assert.equal((await alarms(a))[0].title, '定時訊息沒有送出'); assert.equal((await a.call('mine', room)).later.fail, 1)
  await fails(say(a, room, '在嗎'), 'LINK_NOT_FRIEND: 你們目前無法傳訊息')   // 被封鎖跟不再是好友說的話一樣，不讓人看出自己被封鎖
  await fails(a.call('later_set', l2, room, '再試', soon(3600e3)), 'LINK_NOT_FRIEND'); await a.call('later_drop', l2); await a.call('later_drop', l3)
  const quoted = await say(d, ad, '引用我'), l4 = uuid(); await a.call('later_set', l4, ad, '回你', soon(3600e3), { reply: quoted.id }); await d.call('recall', quoted.id); await due(l4); await tick(); await tick(); assert.equal((await d.call('messages', ad)).messages.at(-1).body, '回你', '引用的那則收回了，話還是要送到')
  ok('定時訊息：改、取消、到時間送一次、封鎖後不送並說原因、引用被收回也送得到')

  // ---------- 封鎖之後 ----------
  for (const [fn, ...x] of [['messages', t.id], ['send', t.id, 'text', '還在嗎', {}, 'zz'], ['react', r1.id, '👍'], ['thread', root.id]]) { if (fn === 'messages' || fn === 'thread') continue; await assert.rejects(a.call(fn, ...x), /LINK_(BLOCKED|FORBIDDEN|NOT_FRIEND)/, fn) }
  await assert.rejects(b.call('messages', t.id), /LINK_FORBIDDEN/, '封鎖的人離開了私聊，也離開訊息串')
  ok('封鎖之後，訊息串一起不能用')

  // ---------- 查找 ----------
  await ago(a, 5); await ago(d, 5)
  for (const [p, text] of [[a, '禮拜六去海邊曬太陽'], [d, '海邊的 Cafe 很好喝'], [a, '100% 會下雨_吧'], [d, '好']]) await say(p, ad, text)
  const rec = await a.call('send', ad, 'asset', '', { name: '語音訊息', mime: 'audio/webm', data: Buffer.from('voice').toString('base64'), rec: true, dur: 7, caption: '我快到海邊了' }, 'v1'); assert.deepEqual([rec.meta.rec, rec.meta.dur, rec.meta.caption], [true, 7, '我快到海邊了'])
  const song = await d.call('send', ad, 'asset', '', { name: '晴天.mp3', mime: 'audio/mpeg', data: Buffer.from('song').toString('base64') }, 'v2')
  const find = async (p, query, kind = 'all', ...rest) => (await p.call('find', ad, query, kind, ...rest)).rows
  assert.deepEqual((await find(a, '海邊')).map((x) => x.text), ['我快到海邊了', '海邊的 Cafe 很好喝', '禮拜六去海邊曬太陽']); assert.deepEqual((await find(a, '海邊 cafe')).length, 1); assert.deepEqual((await find(a, '%')).map((x) => x.text), ['100% 會下雨_吧']); assert.equal((await find(a, '_吧')).length, 1)
  assert.deepEqual((await find(a, '海邊', 'text', d.id)).length, 1); assert.deepEqual((await find(a, '', 'music')).map((x) => x.id), [song.id]); assert.deepEqual((await find(a, '', 'voice')).map((x) => x.id), [rec.id]); assert.deepEqual((await find(a, '晴天')).map((x) => x.name), ['晴天.mp3'])
  assert.deepEqual((await find(a, '', 'link')).map((x) => x.id), [url.id]); assert.equal((await find(a, '', 'photo'))[0].thumb, thumb); assert.ok(!JSON.stringify(await find(a, '', 'photo')).includes(pic)); assert.equal((await find(a, '', 'file')).length, 1)
  assert.deepEqual((await find(a, '海邊', 'all', null, soon(60e3))), []); let page = await a.call('find', ad, '海邊', 'all', null, null, null, null, 1); assert.equal(page.more, true); page = await a.call('find', ad, '海邊', 'all', null, null, null, page.rows[0].id, 5); assert.deepEqual([page.rows.length, page.more], [2, false])
  await fails(c.call('find', ad, '海邊'), 'LINK_FORBIDDEN'); await fails(a.call('find', ad, 'x'.repeat(81)), 'LINK_BAD')
  const at = await d.call('thread', url.id); await say(d, at.id, '串裡也提到海邊'); assert.deepEqual([(await find(a, '海邊'))[0].thread, (await find(a, '海邊'))[0].of], [at.id, url.id], '訊息串裡的也找得到')
  // 聊天首頁的搜尋框：所有聊天室一起找
  let every = await a.call('find_all', '海邊'); const hit = every.rooms.find((x) => x.id === ad); assert.deepEqual([hit.title, hit.n, hit.rows.length, every.more], ['小禾', 2, 2, false], '只找打出來的字；語音字幕和檔名到聊天室裡找'); assert.deepEqual(hit.rows.map((x) => [x.who, x.text]), [['小禾', '海邊的 Cafe 很好喝'], ['Haru', '禮拜六去海邊曬太陽']])
  assert.deepEqual((await a.call('find_all', '海邊 cafe')).rooms.map((x) => [x.id, x.n]), [[ad, 1]]); assert.deepEqual((await c.call('find_all', '海邊')).rooms, [], '別人的聊天找不到'); await fails(a.call('find_all', '  '), 'LINK_BAD'); await fails(a.call('find_all', 'x'.repeat(81)), 'LINK_BAD')
  await a.call('friend_set', d.id, { hidden: true }); assert.ok(!(await a.call('find_all', '海邊')).rooms.some((x) => x.id === ad), '隱藏的聊天不出現在全部搜尋'); await a.call('friend_set', d.id, { hidden: false })
  const days = await a.call('chat_days', ad, soon(-20 * 864e5), soon(864e5), 480); assert.ok(days.days.length >= 1 && days.days.at(-1).n > 3 && days.first); await fails(c.call('chat_days', ad, soon(-864e5), soon(0)), 'LINK_FORBIDDEN')
  ok('查找：中文子字串、多個詞、特殊符號、分類、發送者、日期、翻頁、訊息串')

  // ---------- 清理、匯出 ----------
  assert.deepEqual(await one('select public.warmth_link__chat_sweep() v'), { bundles: 0, copies: 0 }); await run("update warmth_link_bundles set made = made - interval '2 days'"); await run("update warmth_link_copies set made = made - interval '2 days'")
  assert.deepEqual(await one('select public.warmth_link__chat_sweep() v'), { bundles: 0, copies: 0 }, '還有卡片在用就不清'); await run("delete from warmth_link_messages where kind = 'card'"); assert.deepEqual(await one('select public.warmth_link__chat_sweep() v'), { bundles: 2, copies: 2 })
  const out = await one('select public.warmth_link__export_chat($1) v', a.id); assert.equal(out.favorites.length, 3); assert.equal(out.bookmarks[0].topic, '旅行'); assert.ok(!JSON.stringify(out).includes(c.id))
  ok('沒有人用的聊天記錄和檔案每天清掉；自己的收藏、書籤可以匯出')

  // ---------- 不能從瀏覽器叫 ----------
  const inner_ = await run("select p.proname, r from pg_proc p, unnest(array['anon','authenticated']) r where p.pronamespace='public'::regnamespace and starts_with(p.proname,'warmth_link__') and has_function_privilege(r, p.oid, 'execute')")
  assert.deepEqual(inner_, [])
  for (const tb of ['warmth_link_threads', 'warmth_link_bundles', 'warmth_link_bundle_rows', 'warmth_link_copies', 'warmth_link_later', 'warmth_link_reminders', 'warmth_link_bookmarks', 'warmth_link_topics', 'warmth_link_thumbs'])
    assert.equal(await one("select bool_or(has_table_privilege(r, $1, 'select')) v from unnest(array['anon','authenticated']) r", 'public.' + tb), false, tb)
  ok('內部函式和資料表不能從瀏覽器碰')
})

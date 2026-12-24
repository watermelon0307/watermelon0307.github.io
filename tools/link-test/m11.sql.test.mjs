// 一起聽、一起看、直播間在伺服器上的規則：換歌只換一次、投票跳過、誰能控制、位子不重複、直播人數與交接、連線訊號、中繼授權。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), DIR = '../../supabase/migrations/', FILE = new URL(DIR + '20270336_warmth_link_onair.sql', import.meta.url)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  // 中繼的授權在另一組檔案（20270125）：先放原本那一支，再把這個檔案跑兩次
  await db.query(await readFile(new URL(DIR + '20270125_warmth_voice_routes.sql', import.meta.url), 'utf8'))
  await db.query(`create schema if not exists warmth_table_private; create table if not exists warmth_table_private.games (id uuid, gm uuid, phase text); create table if not exists warmth_table_private.voice (game uuid, pid uuid, sid uuid, until_at timestamptz);
    create or replace function warmth_table_private.ok_member(a uuid, b uuid, c uuid) returns boolean language sql as 'select true'`)
  const sql = await readFile(FILE, 'utf8')
  await db.query(sql); await db.query(sql)
  await db.query(`create table if not exists public.warmth_push_subs (id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table if not exists public.warmth_push_queue (id text primary key, user_id uuid not null, device_id text, kind text not null check (kind in ('message', 'call', 'reminder', 'nudge')), title text not null check (char_length(title) <= 60),
      body text not null check (char_length(body) <= 120), url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz, created_at timestamptz not null default now())`)
  const bind = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Date) ? JSON.stringify(x) : x)
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    await run('insert into public.warmth_push_subs(user_id) values ($1)', p.uid)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => bind(args[x])))).rows[0].v }
    p.put = async (room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
    p.play = async (x, act, data = {}) => p.rpc('play', { p_id: x.id ?? x, p_act: act, p_data: data })
    p.live = async (x, act, sid = null, data = {}) => p.rpc('live', { p_id: x.id ?? x, p_act: act, p_session: sid, p_data: data })
    p.see = async (x) => (await p.rpc('mini_get', { p_ids: [x.id ?? x] })).items[0]
    p.news = async () => { const r = await run('select title, body, url from public.warmth_push_queue where user_id = $1 and sent_at is null and url like \'/link/mini/%\' order by url', p.uid); await run('update public.warmth_push_queue set sent_at = now() where user_id = $1', p.uid); return r }
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), d = await join('澪'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); await friend(a, d)
  const group = (await a.call('group_create', '日系同好', [b.id, c.id, d.id])).room
  const song = (who, room, title, ms = 200000, pos = 0) => who.put(room, 'music', 'track', { title, pos, data: { artist: '夜海', ms, src: { t: 'ncm', id: '1' } } })
  const back = (x, sec) => run(`update public.warmth_mini_items set data = data || jsonb_build_object('at', (data ->> 'at')::bigint - $2) where id = $1`, x.id, Math.round(sec * 1000))

  // ---------- 音樂台 ----------
  const [d1, d2] = (await Promise.all([a.rpc('deck', { p_room: ab }), b.rpc('deck', { p_room: ab })])).map((r) => r.item)
  assert.equal(d1.id, d2.id); assert.equal(d1.author, undefined); assert.equal((await a.rpc('deck', { p_room: ab })).item.id, d1.id)
  await fails(z.rpc('deck', { p_room: ab }), 'LINK_FORBIDDEN'); await fails(z.play(d1, 'play'), 'LINK_FORBIDDEN'); await fails(z.play(d1, 'here'), 'LINK_FORBIDDEN')
  await fails(a.play(id(), 'play'), 'LINK_GONE'); await fails(a.play(d1, 'boom'), 'LINK_BAD'); await fails(a.play(d1, 'seat', { s: 'A1' }), 'LINK_BAD')
  ok('音樂台一個聊天室一台：兩個人同時第一次打開也只有一台；外人進不來')

  const s1 = await song(a, ab, '潮汐', 200000, 1024), s2 = await song(b, ab, '夏之遠雷', 180000, 2048), s3 = await song(a, ab, '晴天前夜', 90000, 3072)
  let r = await a.play(d1, 'play')
  assert.deepEqual([r.item.data.track, r.item.data.playing, r.item.data.pos, r.item.data.len, r.item.data.by], [s1.id, true, 0, 200000, a.id])
  assert.ok(r.item.data.at > r.now && r.item.data.at < r.now + 1500, '開始前留一點時間給大家載入')
  assert.equal((await b.see(s1)).state, 'on')
  const both = await Promise.all([a.play(d1, 'turn', { from: s1.id, to: 'next' }), b.play(d1, 'turn', { from: s1.id, to: 'next' })])
  assert.deepEqual(both.map((x) => x.done).sort(), [false, true]); assert.ok(both.every((x) => x.item.data.track === s2.id))
  assert.equal((await a.see(s1)).state, 'played'); assert.ok((await a.see(s1)).data.when > 0)
  r = await a.play(d1, 'turn', { from: s2.id, why: 'end' }); assert.equal(r.done, false, '時間還沒到，不會提早換歌')
  await back(d1, 179)
  const ends = await Promise.all([a, b, a].map((p) => p.play(d1, 'turn', { from: s2.id, why: 'end' })))
  assert.equal(ends.filter((x) => x.done).length, 1); assert.ok(ends.every((x) => x.item.data.track === s3.id))
  r = await b.play(d1, 'turn', { from: s3.id, to: 'prev' }); assert.equal(r.item.data.track, s2.id)
  assert.equal((await a.see(s3)).state, undefined); assert.ok((await a.see(s3)).pos < 1024)
  ok('換歌：兩個人同時按只換一首；歌放完了誰先回報都只換一次；上一首會把現在這首放回最前面')

  r = await b.play(d1, 'pause', { pos: 41.2345 }); assert.deepEqual([r.item.data.playing, r.item.data.pos, r.item.data.act], [false, 41.235, 'pause'])
  assert.equal((await a.play(d1, 'pause')).done, false)
  r = await a.play(d1, 'play'); assert.deepEqual([r.item.data.playing, r.item.data.pos], [true, 41.235]); assert.ok(r.item.data.at <= r.now)
  assert.equal((await b.play(d1, 'play')).done, false, '兩個人都按播放，不會重新開始')
  await back(d1, 10); r = await b.play(d1, 'pause'); assert.ok(Math.abs(r.item.data.pos - 51.235) < .5, '沒給秒數就用伺服器算的')
  r = await a.play(d1, 'seek', { pos: 9999 }); r = await a.play(d1, 'play'); await back(d1, 5); r = await a.play(d1, 'pause'); assert.ok(r.item.data.pos <= 180, '不會超過歌的長度')
  assert.ok(r.item.data.n >= 9); await fails(a.play(d1, 'seek', '"x"'), 'LINK_BAD')
  ok('播放、暫停、跳到某一秒：狀態只有一份，算得出現在第幾秒')

  await a.play(d1, 'set', { loop: 'one' }); await a.play(d1, 'play', { pos: 179 }); r = await a.play(d1, 'turn', { from: s2.id, why: 'end' }); assert.equal(r.item.data.track, s2.id); assert.equal(r.item.data.pos, 0)
  await a.play(d1, 'set', { loop: 'all' }); r = await a.play(d1, 'turn', { from: s2.id, to: 'next' }); assert.equal(r.item.data.track, s3.id); assert.deepEqual([(await a.see(s2)).state, (await a.see(s2)).pos > 1024], [undefined, true])
  r = await a.play(d1, 'turn', { from: s3.id, to: 'next' }); assert.equal(r.item.data.track, s2.id, '循環：放完的排到最後面')
  await a.play(d1, 'set', { loop: '' }); await a.play(d1, 'turn', { to: 'next' }); r = await a.play(d1, 'turn', { to: 'next' })
  assert.deepEqual([r.item.data.track, r.item.data.playing, r.item.data.act], [undefined, false, 'stop'])
  assert.equal((await a.play(d1, 'play')).item.data.track, undefined, '清單空了就停著')
  ok('單曲循環、整份循環、放完就停')

  const q = []; for (let n = 0; n < 5; n++) q.push(await song(a, ab, '第 ' + (n + 1) + ' 首', 60000, (n + 1) * 1024))
  const order = async () => (await a.rpc('mini', { p_room: ab, p_app: 'music' })).items.filter((x) => x.kind === 'track' && !x.state).sort((x, y) => x.pos - y.pos).map((x) => +x.title.slice(2, 3))
  await b.play(d1, 'move', { id: q[4].id, before: q[0].id }); assert.deepEqual(await order(), [5, 1, 2, 3, 4])
  await b.play(d1, 'move', { id: q[0].id, before: q[3].id }); assert.deepEqual(await order(), [5, 2, 3, 1, 4])
  await b.play(d1, 'move', { id: q[4].id, before: null }); assert.deepEqual(await order(), [2, 3, 1, 4, 5])
  for (let n = 0; n < 60; n++) await a.play(d1, 'move', { id: q[n % 2 ? 1 : 2].id, before: q[n % 2 ? 2 : 1].id })
  assert.deepEqual(await order(), [2, 3, 1, 4, 5], '來回插六十次順序還是對的')
  ok('排隊的順序可以拖，插很多次也不會亂')

  // ---------- 群裡：投票跳過、只有管理者控制 ----------
  const g = (await b.rpc('deck', { p_room: group })).item, g1 = await song(a, group, '群一', 100000, 1024), g2 = await song(b, group, '群二', 100000, 2048), g3 = await song(c, group, '群三', 100000, 3072)
  for (const p of [a, b, c, d]) await p.play(g, 'here', { s: 'ok' })
  await b.play(g, 'play'); await fails(b.play(g, 'turn', { from: g1.id, to: 'next' }), 'LINK_VOTE')
  await fails(z.play(g, 'skip'), 'LINK_FORBIDDEN')
  r = await b.play(g, 'skip', { from: g1.id }); assert.equal(r.item.data.track, g1.id, '四個人在聽，一票不夠'); assert.deepEqual((await a.see(g1)).marks.map((m) => [m.p, m.k]), [[b.id, 'skip']])
  await b.play(g, 'skip', { on: false }); assert.equal((await a.see(g1)).marks.length, 0)
  await b.play(g, 'skip'); r = await c.play(g, 'skip'); assert.deepEqual([r.item.data.track, r.item.data.act], [g2.id, 'skip'], '一半的人想跳過就換')
  r = await b.play(g, 'skip'); assert.equal(r.item.data.track, g3.id, '自己放的歌自己可以直接跳過')
  r = await a.play(g, 'skip'); assert.equal(r.item.data.track, undefined, '群主可以直接跳過'); assert.equal((await a.see(g2)).marks.length, 0)
  assert.deepEqual((await a.see(g1)).data.with.sort(), [a.id, b.id, c.id, d.id].sort(), '聽過的歌記得當時誰在')
  await fails(b.play(g, 'set', { who: 'lead' }), 'LINK_FORBIDDEN'); await a.play(g, 'set', { who: 'lead' })
  await song(b, group, '群四'); for (const act of ['play', 'pause', 'seek', 'move']) await fails(b.play(g, act, { pos: 1 }), 'LINK_FORBIDDEN')
  assert.equal((await a.play(g, 'play')).item.data.playing, true); await a.play(g, 'set', { who: 'any' }); assert.equal((await a.see(g)).data.who, undefined)
  await fails(b.put(group, 'music', 'deck', { data: { playing: false } }, { id: g.id, ver: (await b.see(g)).ver }), 'LINK_FORBIDDEN')
  ok('群組：別人放的歌要一半的人同意才跳過；可以設成只有管理者控制，繞過去改也不行')

  // ---------- 在場 ----------
  const rev = async () => (await a.rpc('mini', { p_room: group, p_app: 'music' })).rev, r0 = await rev()
  await a.play(g, 'here', { s: 'ok' }); assert.equal(await rev(), r0, '一樣的狀態續報不會吵醒大家')
  await a.play(g, 'here', { s: 'wait' }); assert.ok(await rev() > r0)
  await run(`update public.warmth_mini_marks set at = now() - interval '2 minutes' where item = $1 and kind = 'here' and pid = any ($2)`, g.id, [c.id, d.id])
  const g5 = await song(a, group, '群五'); await a.play(g, 'turn', { to: g5.id }); r = await b.play(g, 'skip'); assert.notEqual(r.item.data.track, g5.id, '沒回報的人不算在場，兩個人裡的一票就是一半')
  await b.play(g, 'here', { on: false }); assert.ok(!(await a.see(g)).marks.some((m) => m.p === b.id))
  await a.rpc('hush', { p_room: group, p_user: c.id, p_minutes: 10 })
  assert.ok((await c.play(g, 'here', { s: 'ok' })).item, '被禁言的人還是可以一起聽'); await fails(c.play(g, 'pause'), 'LINK_MUTED')
  await a.rpc('hush', { p_room: group, p_user: c.id, p_minutes: 0 })
  // 四個人同時報到、按播放、送一句話、拖順序：不能互相卡死
  await Promise.all([a, b, c, d].flatMap((p, n) => Array.from({ length: 10 }, (_, k) => [() => p.play(g, 'here', { s: 's' + k }), () => p.play(g, k % 2 ? 'play' : 'pause'), () => p.put(group, 'music', 'line', { parent: g5.id, body: '這裡好聽 ' + n + k, pos: k }), () => p.play(g, 'here', { on: false })][(k + n) % 4]()))).then((r) => assert.equal(r.length, 40))
  ok('在場名單：半分鐘回報一次、沒變化不吵別人、斷線的不算')

  // ---------- 一起看 ----------
  const show = await a.put(group, 'cinema', 'show', { title: '夏日電影夜', due: '2027-01-10T12:00:00Z', data: { tz: 'Asia/Taipei' } })
  await fails(a.play(show, 'start'), 'LINK_BAD'); await fails(a.play(show, 'src', { src: { t: 'nope' } }), 'LINK_BAD'); await fails(a.play(show, 'src', { src: { t: 'url', u: 'javascript:alert(1)' } }), 'LINK_BAD')
  r = await b.play(show, 'src', { src: { t: 'url', u: 'https://example.com/a.mp4' }, len: 5400000 }); assert.deepEqual([r.item.data.src.t, r.item.data.len], ['url', 5400000])
  await a.play(show, 'seat', { s: 'D5' }); await fails(b.play(show, 'seat', { s: 'D5' }), 'LINK_TAKEN'); await fails(b.play(show, 'seat', { s: 'Z9' }), 'LINK_BAD'); await b.play(show, 'seat', { s: 'D6' }); await b.play(show, 'seat', { s: 'D7' })
  const two = await Promise.allSettled([c.play(show, 'seat', { s: 'D6' }), d.play(show, 'seat', { s: 'D6' })]); assert.deepEqual(two.map((x) => x.status).sort(), ['fulfilled', 'rejected'])
  assert.equal((await a.see(show)).marks.filter((m) => m.k === 'seat').length, 3)
  await b.news(); r = await a.play(show, 'start', { lead: 5000 }); assert.equal(r.item.state, 'on'); assert.ok(r.item.data.at - r.now > 4500 && r.item.data.at - r.now <= 5000)
  assert.deepEqual((await b.news()).map((x) => [x.title, x.url]), [['夏日電影夜', '/link/mini/' + group + '/cinema/' + show.id]], '選了位子、人還沒到的會收到通知'); assert.equal((await a.news()).length, 0)
  await back(show, 65); r = await b.play(show, 'pause', { why: 'wc' }); assert.equal(r.item.data.wait.length, 1); assert.ok(Math.abs(r.item.data.pos - 60) < 1)
  r = await c.play(show, 'pause', { why: 'wc' }); assert.equal(r.item.data.wait.length, 2)
  r = await b.play(show, 'back', { play: true, lead: 3000 }); assert.deepEqual([r.item.data.playing, r.item.data.wait.map((w) => w.p)], [false, [c.id]], '還有人沒回來就繼續等')
  r = await c.play(show, 'back', { play: true, lead: 3000 }); assert.deepEqual([r.item.data.playing, r.item.data.wait], [true, undefined])
  await a.play(show, 'set', { who: 'lead' }); await fails(b.play(show, 'pause'), 'LINK_FORBIDDEN'); await b.play(show, 'ask'); assert.ok((await a.see(show)).marks.some((m) => m.k === 'ask' && m.p === b.id))
  await a.play(show, 'pause'); assert.ok(!(await a.see(show)).marks.some((m) => m.k === 'ask'), '停下來之後就不用再問')
  await fails(b.play(show, 'end'), 'LINK_FORBIDDEN'); r = await a.play(show, 'end'); assert.equal(r.item.state, 'done'); assert.ok(r.item.data.over)
  await fails(a.play(show, 'play'), 'LINK_TOO_LATE'); r = await a.play(show, 'undo'); assert.equal(r.item.state, 'on'); await a.play(show, 'end')
  await run(`update public.warmth_mini_items set data = data || jsonb_build_object('over', 1000) where id = $1`, show.id); assert.equal((await a.play(show, 'undo')).done, false)
  const note = await c.put(group, 'cinema', 'note', { parent: show.id, body: '這個光好漂亮', pos: 61.5 }); assert.equal((await b.see(note)).pos, 61.5); await fails(b.put(group, 'cinema', 'note', { body: '改' }, { id: note.id, ver: 1 }), 'LINK_FORBIDDEN')
  ok('一起看：片源檢查、位子不重複、倒數開演與通知、有人離席、想停一下、散場與反悔')

  const send = (p, room, card) => p.rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card }, p_client_id: id() })
  const msg = await send(b, group, { t: 'ticket', id: show.id, title: '假的片名' })
  assert.deepEqual([msg.meta.card.title, msg.meta.card.sub, msg.meta.card.seat, msg.body], ['夏日電影夜', '1 月 10 日 20:00 開演', 'D7', '[電影票] 夏日電影夜'])
  await fails(send(a, ab, { t: 'ticket', id: show.id }), 'LINK_GONE')
  ok('電影票卡片：內容由伺服器填，不能拿別的聊天室的場次')

  // ---------- 直播 ----------
  const sid = Object.fromEntries([a, b, c, d].map((p) => [p.id, id()])), S = (p) => sid[p.id], fresh = (p) => (sid[p.id] = id())
  const live = await a.put(group, 'live', 'live', { title: '深夜畫畫' })
  await fails(b.live(live, 'enter', S(b)), 'LINK_WAIT'); await fails(z.live(live, 'look'), 'LINK_FORBIDDEN'); await fails(b.live(live, 'set', null, { title: '亂改' }), 'LINK_FORBIDDEN')
  await b.news(); r = await a.live(live, 'enter', S(a)); assert.deepEqual([r.role, r.item.state, r.item.data.now], ['host', 'on', 0]); assert.deepEqual((await b.news()).map((x) => [x.title, x.body]), [['深夜畫畫', '藍瀨開台了']])
  r = await b.live(live, 'enter', S(b)); assert.deepEqual([r.role, r.seats.map((x) => x.role), r.item.data.now, r.item.data.peak], ['watch', ['host', 'watch'], 1, 1]); await c.live(live, 'enter', S(c))
  assert.equal((await d.live(live, 'look')).seats.length, 3); assert.ok(!JSON.stringify((await d.live(live, 'look')).seats).includes(S(a)), '沒進場的人拿不到連線編號')
  const other = await b.put(group, 'live', 'live', { title: '搶著播' }); await fails(b.live(other, 'enter', id()), 'LINK_BUSY')
  ok('開台：主播進場才開始、群裡一次一場、觀眾名單')
  // 聊天室頂列下面那一條：誰在聽、誰在看、誰在播；外人看不到，封鎖的人不算在裡面
  const air = async (p, room = group) => (await p.rpc('onair', { p_room: room })).on
  let on = await air(d); assert.deepEqual(on.filter((x) => x.app === 'live').map((x) => [x.id, x.host, x.with.length]), [[live.id, a.id, 3]]); await fails(air(z), 'LINK_FORBIDDEN')
  const solo = (await a.rpc('deck', { p_room: ab })).item; await a.play(solo, 'here', { on: false }); await b.play(solo, 'here', { on: false }); assert.deepEqual(await air(a, ab), [], '沒有人在場就不出現')
  const tune = await song(b, ab, '頂列看得到的歌', 200000, 5e6); await a.play(solo, 'turn', { to: tune.id }); await b.play(solo, 'here', {}); on = await air(a, ab); assert.deepEqual(on, [{ app: 'music', id: solo.id, title: '頂列看得到的歌', with: [b.id], host: null }])
  await b.play(solo, 'here', { on: false }); assert.deepEqual(await air(a, ab), [])
  ok('聊天室看得到現在誰在聽、誰在播，沒有人在場就不出現')

  const offer = { type: 'offer', sdp: 'v=0' }
  await a.live(live, 'signal', S(a), { to: S(b), body: offer }); await fails(b.live(live, 'signal', S(b), { to: S(c), body: offer }), 'LINK_FORBIDDEN'); await fails(b.live(live, 'signal', S(a), { to: S(c), body: offer }), 'LINK_SEAT')
  await fails(a.live(live, 'signal', S(a), { to: S(b), body: { type: 'x', sdp: '' } }), 'LINK_BAD'); await fails(a.live(live, 'signal', S(a), { to: S(b), body: { type: 'offer', sdp: 'x'.repeat(40001) } }), 'LINK_BAD')
  r = await b.live(live, 'sync', S(b)); assert.deepEqual(r.pending.map((x) => [x.from, x.body.type]), [[S(a), 'offer']]); assert.equal((await b.live(live, 'sync', S(b))).pending.length, 1, '沒說收到就再給一次')
  assert.equal((await b.live(live, 'sync', S(b), { got: [r.pending[0].id] })).pending.length, 0); assert.equal((await c.live(live, 'sync', S(c))).pending.length, 0)
  await fails(d.live(live, 'sync', id()), 'LINK_SEAT'); await fails(b.live(live, 'sync', id()), 'LINK_MOVED');   // 同一個人在另一台裝置進場了：舊的那台停下來，不要搶回來
  assert.deepEqual(await a.live(live, 'signal', S(a), { to: id(), body: offer }), { gone: true })
  const route = (p, s) => p.rpc('voice_route', { p_kind: 'table', p_room: live.id, p_session: s })
  assert.equal((await route(b, S(b))).v, 1); await fails(route(b, S(a)), 'LINK_ROUTE'); await fails(route(z, S(b)), 'LINK_ROUTE'); await fails(a.rpc('voice_route', { p_kind: 'air', p_room: live.id, p_session: null }), 'LINK_ROUTE_INPUT')
  ok('連線訊號：只給該連的兩個人、確認收到才刪；中繼只給真的在場的人')

  await b.rpc('mini_mark', { p_id: live.id, p_kind: 'hand', p_value: 'true' }); await fails(c.live(live, 'call', null, { p: b.id, on: true }), 'LINK_FORBIDDEN')
  r = await a.live(live, 'call', S(a), { p: b.id, on: true }); assert.deepEqual([r.item.data.voice, r.item.marks.length], [[b.id], 0]); fresh(b); assert.equal((await b.live(live, 'enter', S(b))).role, 'voice')
  await b.live(live, 'signal', S(b), { to: S(c), body: offer }); await a.live(live, 'call', S(a), { p: c.id, on: true }); await d.live(live, 'enter', S(d)); await fails(a.live(live, 'call', S(a), { p: d.id, on: true }), 'LINK_LIMIT')
  await c.live(live, 'call', null, { p: c.id, on: false }); assert.deepEqual((await a.see(live)).data.voice, [b.id])
  ok('舉手上麥：主播請人才行、最多兩位、可以自己下麥')

  await fails(b.live(live, 'take', S(b)), 'LINK_GONE'); await a.live(live, 'pass', S(a), { p: b.id }); await fails(c.live(live, 'take', S(c)), 'LINK_GONE'); await b.live(live, 'pass', S(b), { p: null }); assert.equal((await a.see(live)).data.next, undefined)
  await a.live(live, 'pass', S(a), { p: b.id }); r = await b.live(live, 'take', S(b)); assert.deepEqual([r.item.data.host, r.item.data.hosts.map((x) => x.p), r.item.data.voice], [b.id, [a.id, b.id], []])
  fresh(b); fresh(a); assert.equal((await b.live(live, 'enter', S(b))).role, 'host'); assert.equal((await a.live(live, 'enter', S(a))).role, 'watch'); await fails(a.live(live, 'set', S(a), { title: '換我改' }), 'LINK_FORBIDDEN')
  assert.equal((await b.live(live, 'set', S(b), { title: '換阿落播', mode: 'screen', off: true })).item.title, '換阿落播')
  await fails(b.live(live, 'shot', S(b), { id: id() }), 'LINK_GONE'); const blob = id(); await b.rpc('mini_blob_put', { p_room: group, p_id: blob, p_data: 'data:image/jpeg;base64,/9j/4AAQ' }); assert.equal((await b.live(live, 'shot', S(b), { id: blob })).item.data.shots[0].id, blob)
  ok('交給別人播：對方答應才換手，換手之後原本的主播變觀眾；主播可以留畫面')

  // 滿六個人
  const crowd = []; for (let n = 0; n < 5; n++) { const p = await join('觀眾' + n); await friend(a, p); crowd.push(p) }
  await a.rpc('invite', { p_room: group, p_ids: crowd.map((p) => p.id) }); let full = 0; for (const p of crowd) await p.live(live, 'enter', id()).catch((e) => { assert.match(e.message, /^LINK_FULL/); full++ })
  assert.equal(full, 2, '主播以外最多六個人'); assert.equal((await a.see(live)).data.now, 6); await crowd[0].live(live, 'leave'); assert.equal((await a.see(live)).data.now, 5)
  await a.rpc('block', { p_user: c.id }); assert.ok(!(await a.live(live, 'look')).seats.some((x) => x.p === c.id), '封鎖的人不會出現在名單')
  await fails(a.live(live, 'signal', S(a), { to: S(c), body: offer }), 'LINK_')
  ok('最多六個人看，有人離開才有位子；封鎖的人互相看不到')

  await run(`update public.warmth_live_seats set until_at = now() - interval '30 seconds' where item = $1 and role = 'host'`, live.id); assert.equal((await d.live(live, 'sync', S(d))).item.state, 'on', '斷線一下還等得到')
  await run(`update public.warmth_live_seats set until_at = now() - interval '61 seconds' where item = $1 and role = 'host'`, live.id); r = await d.live(live, 'look'); assert.equal(r.item.state, 'done'); assert.deepEqual(r.seats, []); assert.ok(r.item.data.secs >= 0)
  await fails(d.live(live, 'enter', id()), 'LINK_TOO_LATE'); assert.equal((await run('select count(*)::int n from public.warmth_live_signals'))[0].n, 0)
  const last = await d.put(group, 'live', 'live', { title: '收尾' }); await d.live(last, 'enter', S(d)); await fails(b.live(last, 'end'), 'LINK_FORBIDDEN'); r = await a.live(last, 'end'); assert.equal(r.item.state, 'done')
  const drop = await d.put(group, 'live', 'live', { title: '沒關好' }); await d.live(drop, 'enter', id()); await run(`update public.warmth_live_seats set until_at = now() - interval '5 minutes' where item = $1`, drop.id)
  assert.equal((await run('select public.warmth_link__live_sweep() n'))[0].n, 1); assert.equal((await d.see(drop)).state, 'done')
  ok('主播斷線一分鐘就結束；管理者可以收掉；沒人看的時候排程也會收')

  // ---------- 受保護帳號、離開的人、解除好友 ----------
  const kid = await join('小禾'); const ak = await friend(a, kid); await run(`create table if not exists public.warmth_caps (user_id uuid primary key, caps jsonb not null)`); await run(`insert into public.warmth_caps(user_id, caps) values ($1, '{"minor":"true"}')`, kid.uid)
  const kidLive = await a.put(ak, 'live', 'live', { title: '給小禾看' }); await a.live(kidLive, 'enter', id())
  await fails(kid.live(kidLive, 'enter', id()), 'LINK_CALL_PROTECTED'); assert.equal((await kid.live(kidLive, 'look')).seats.length, 1)
  const kl = (await kid.rpc('deck', { p_room: ak })).item; assert.ok((await kid.play(kl, 'here')).item, '受保護的帳號一樣可以一起聽')
  await a.rpc('remove', { p_room: group, p_user: b.id })
  await fails(b.play(g, 'here'), 'LINK_FORBIDDEN'); await fails(b.live(last, 'look'), 'LINK_FORBIDDEN')
  await run('delete from public.warmth_link_friends where user_id = any ($1) and friend_id = any ($1)', [a.id, b.id]); await fails(a.play(d1, 'play'), 'LINK_NOT_FRIEND'); await fails(a.play(d1, 'here'), 'LINK_NOT_FRIEND')
  ok('被移出的人馬上什麼都做不了；不是好友了只能看')
})

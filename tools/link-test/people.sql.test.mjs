// 好友頁、時間軸、群聊清單、群成員關係、申請反悔與通知、紀念日提醒的資料庫規則。只用本機的臨時 PostgreSQL，不連網。
import { strict as assert } from 'node:assert'
import { randomUUID as uid } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270325_warmth_link_people.sql', async ({ db, person, session, load }) => {
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default \'{}\')')
  await db.query('create table public.warmth_push_subs(user_id uuid)')
  await db.query(`create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null, title text not null, body text not null,
    url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)`)
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const join = async (name, minor) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    if (minor) await db.query('insert into public.warmth_caps values ($1, \'{"minor":true}\')', [p.uid])
    await db.query('insert into public.warmth_push_subs values ($1)', [p.uid]); p.name = name
    return p
  }
  const pushes = async (p) => (await db.query('select title, body, url, tag from public.warmth_push_queue where user_id = $1 and cancelled_at is null order by id', [p.uid])).rows
  const quiet = () => db.query('delete from public.warmth_push_queue')
  const ask = async (x, y, note = '', opts = {}) => { await x.rpc('lookup', { p_by: 'code', p_key: y.code }); return x.rpc('apply', { p_user: y.id, p_note: note, p_opts: opts }) }
  const inbox = async (p, from) => (await p.rpc('requests')).incoming.find((r) => r.from.id === from.id)
  const pal = async (x, y) => { await ask(x, y); return (await y.rpc('respond', { p_id: (await inbox(y, x)).id, p_accept: true })).room }
  const friend = (p, q, known) => p.rpc('friend', { p_friend: q.id, ...(known ? { p_known: known } : {}) })

  const a = await join('藍瀨'), b = await join('阿落'), c = await join('小滿'), d = await join('Haru'), e = await join('路人'), kid = await join('小朋友', true)
  const ab = await pal(a, b); await pal(a, c); await pal(b, c); await pal(a, d); await pal(b, d)

  // ---------- 好友頁 ----------
  assert.deepEqual(await friend(a, e), { state: 'none' })
  assert.deepEqual(await friend(a, { id: uid() }), { state: 'none' }, '不存在的人和不認識的人一樣')
  assert.deepEqual(await friend(a, a), { state: 'self' })
  await a.rpc('friend_set', { p_friend: b.id, p_patch: { memo: '對花生過敏', remark: '落落', starred: true } })
  let r = await friend(a, b)
  assert.equal(r.state, 'friend'); assert.equal(r.remark, '落落'); assert.equal(r.memo, '對花生過敏'); assert.equal(r.room, ab); assert.equal(r.source.by, 'code')
  assert.ok(!JSON.stringify(await friend(b, a)).includes('花生') && !JSON.stringify(await friend(b, a)).includes('落落'), '備註和備忘只有自己看得到')
  const row = (await a.rpc('contacts')).friends.find((x) => x.id === b.id)
  for (const k of Object.keys(row)) assert.deepEqual(r[k], row[k], '跟通訊錄的一列同一個樣子：' + k)
  await b.rpc('profile_set', { p_avatar: 'data:image/png;base64,' + Buffer.from('b').toString('base64') })
  r = await friend(a, b); assert.ok(r.avatar); assert.equal((await friend(a, b, { [b.id]: r.face })).avatar, null, '照片沒變就不再傳')
  // 最近在線：對方選了隱身就什麼都沒有
  await b.rpc('privacy', { p_options: { presence: 'online' } }); await db.query("update warmth_link_profiles set active_at = now() - interval '20 minutes' where id = $1", [b.id])
  r = await friend(a, b); assert.ok(r.seen); assert.equal(r.online, null)
  await db.query('update warmth_link_profiles set active_at = now() where id = $1', [b.id]); assert.equal((await friend(a, b)).online, 'online')
  await b.rpc('privacy', { p_options: { presence: 'hidden' } }); r = await friend(a, b); assert.equal(r.seen, null); assert.equal(r.online, null)
  ok('好友頁一次拿齊；備註備忘只有自己看得到；隱身就看不到最近在線')

  // ---------- 共同好友與一起在的群 ----------
  assert.deepEqual((await friend(a, b)).common.sort(), [c.id, d.id].sort())
  await d.rpc('privacy', { p_options: { mutual: false } }); assert.deepEqual((await friend(a, b)).common, [c.id], '中間的人自己關掉就不會被看出來')
  await b.rpc('privacy', { p_options: { mutual: false } }); assert.equal((await friend(a, b)).common, null, '對方關掉就整個不給')
  await b.rpc('privacy', { p_options: { mutual: true } })
  const g = (await a.rpc('group_create', { p_name: '週末讀書會', p_ids: [b.id, c.id] })).room
  await db.query("insert into public.warmth_link_rooms(kind, name, owner_id, parent) select 'group', '頻道', owner_id, id from public.warmth_link_rooms where id = $1", [g])
  await db.query("insert into public.warmth_link_members(room_id, user_id) select r.id, m.user_id from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.parent where r.name = '頻道'")
  assert.deepEqual((await friend(a, b)).groups, [{ id: g, name: '週末讀書會', n: 3 }], '頻道不算一個群')
  assert.deepEqual((await friend(a, d)).groups, [])
  ok('共同好友照兩邊的設定；頻道不混進群聊')

  // ---------- 申請：反悔、處理過的、對話不過期、通知 ----------
  await quiet()
  await ask(e, a, '我是路人，讀書會認識的'); r = await inbox(a, e)
  let p = await pushes(a); assert.deepEqual(p.map((x) => [x.title, x.body, x.url]), [['新的好友申請', '路人 想加你為好友', '/link/social/requests']]); assert.ok(!JSON.stringify(p).includes('讀書會'), '通知裡沒有對方寫的字')
  await e.rpc('request_note', { p_id: r.id, p_body: '補充一句' }); assert.equal((await pushes(a)).length, 1, '還沒回之前補充不會再吵一次')
  await db.query("update warmth_link_requests set expires_at = now() + interval '1 hour' where id = $1", [r.id])
  await a.rpc('request_note', { p_id: r.id, p_body: '哪一場？' }); assert.ok(new Date((await inbox(a, e)).expires) - Date.now() > 6.9 * 864e5, '有人回了就不會說到一半過期')
  assert.equal((await pushes(e))[0].body, '回覆了你'); await e.rpc('request_note', { p_id: r.id, p_body: '三月那場' }); assert.ok((await pushes(a)).some((x) => x.tag === 'link:note:' + r.id))
  await quiet(); assert.equal((await a.rpc('respond', { p_id: r.id, p_accept: false })).state, 'declined')
  assert.equal((await pushes(e)).length, 0, '婉拒不通知對方')
  let box = await a.rpc('requests'); assert.equal(box.incoming.length, 0); assert.deepEqual(box.handled.filter((x) => x.from.id === e.id).map((x) => [x.status, x.again]), [['declined', true]])
  assert.equal((await e.rpc('requests')).outgoing[0].status, 'pending')
  assert.equal((await e.rpc('requests')).handled.length, 0, '申請的人看不到任何處理紀錄')
  assert.equal((await a.rpc('respond', { p_id: r.id, p_accept: false, p_opts: { undo: true } })).state, 'pending'); assert.equal((await inbox(a, e)).id, r.id)
  await a.rpc('respond', { p_id: r.id, p_accept: false }); await fails(a.rpc('respond', { p_id: r.id, p_accept: false }), 'LINK_ALREADY')
  await fails(b.rpc('respond', { p_id: r.id, p_accept: true }), 'LINK_NOT_FOUND')
  assert.equal((await a.rpc('respond', { p_id: r.id, p_accept: true, p_opts: { remark: '讀書會路人' } })).state, 'friend', '婉拒後改變主意')
  assert.equal((await friend(a, e)).remark, '讀書會路人'); assert.equal((await pushes(e))[0].body, '接受了你的好友申請'); assert.equal((await pushes(e))[0].url, '/link/social/friend=' + a.id)
  assert.equal((await a.rpc('requests')).handled.find((x) => x.id === r.id).status, 'accepted')
  const f = await join('Akira'); await ask(f, a); r = await inbox(a, f); await a.rpc('respond', { p_id: r.id, p_accept: false }); await f.rpc('request_cancel', { p_id: r.id })
  await quiet(); await a.rpc('pref_set', { p_key: 'notify', p_value: { request: false } }); await ask(await join('不想被吵'), a); assert.equal((await pushes(a)).length, 0, '關掉申請通知就不排'); await a.rpc('pref_set', { p_key: 'notify', p_value: null })
  await fails(a.rpc('respond', { p_id: r.id, p_accept: true }), 'LINK_ALREADY'); assert.ok(!(await a.rpc('requests')).handled.some((x) => x.from.id === f.id), '對方收回了就不能再反悔')
  ok('申請：婉拒不通知、期限內可以反悔、有回覆就延長、通知不含內容')

  // ---------- 陌生訊息 ----------
  await quiet(); const s1 = await join('陌生一'), s2 = await join('陌生二')
  for (const s of [s1, s2]) assert.equal((await ask(s, a, '嗨，看到你的書單', { talk: true })).state, 'pending_out')
  assert.equal((await a.rpc('contacts')).strangers, 2); assert.equal((await pushes(a)).length, 0, '陌生訊息不推播')
  r = (await a.rpc('requests')).strangers.find((x) => x.from.id === s1.id); await a.rpc('request_note', { p_id: r.id, p_body: '嗨' }); assert.equal((await pushes(s1))[0].url, '/link/social/strangers')
  assert.deepEqual(await a.rpc('strangers_clear'), { cleared: 2 }); assert.deepEqual(await a.rpc('strangers_clear'), { cleared: 0 })
  assert.equal((await a.rpc('requests')).strangers.length, 0); assert.equal((await s2.rpc('requests')).outgoing[0].status, 'pending', '寫的人不知道被清掉')
  ok('陌生訊息可以一次清掉，對方不會知道')

  // ---------- 分組與排序 ----------
  const folder = async (name, parent, id) => (await a.rpc('folder_save', { p_id: id ?? null, p_name: name, p_parent: parent ?? null })).id
  const f1 = await folder('一'), f2 = await folder('二', f1), f3 = await folder('三', f2), x1 = await folder('甲'), x2 = await folder('乙', x1)
  await fails(folder('甲', f3, x1), 'LINK_LIMIT'); assert.equal(await folder('甲', f2, x1), x1, '剛好四層可以')
  await fails(folder('一', x2, f1), 'LINK_BAD'); await folder('甲', null, x1)
  await fails(b.rpc('people_sort', { p_kind: 'folder', p_ids: [] }), 'LINK_BAD'); await fails(b.rpc('people_sort', { p_kind: 'room', p_ids: [f1] }), 'LINK_BAD')
  await b.rpc('people_sort', { p_kind: 'folder', p_ids: [x1, f1] }); assert.deepEqual((await a.rpc('contacts')).folders.filter((x) => !x.parent).map((x) => x.id), [f1, x1], '別人排不動我的')
  await a.rpc('people_sort', { p_kind: 'folder', p_ids: [x1, f1] }); assert.deepEqual((await a.rpc('contacts')).folders.filter((x) => !x.parent).map((x) => x.id), [x1, f1])
  const inside = async (id) => (await a.rpc('contacts')).friends.filter((x) => x.folder === id).map((x) => x.id).sort()
  await a.rpc('folder_fill', { p_id: f1, p_ids: [b.id, c.id, uid()] }); assert.deepEqual(await inside(f1), [b.id, c.id].sort(), '不是好友的編號不理')
  await a.rpc('folder_fill', { p_id: f2, p_ids: [c.id] }); assert.deepEqual([await inside(f1), await inside(f2)], [[b.id], [c.id]], '一個人只會在一個分組')
  await a.rpc('folder_fill', { p_id: f1, p_ids: [] }); assert.deepEqual(await inside(null).then((l) => l.includes(b.id)), true); await fails(b.rpc('folder_fill', { p_id: f1, p_ids: [a.id] }), 'LINK_NOT_FOUND')
  const t1 = (await a.rpc('tag_save', { p_name: '畫師', p_color: 3, p_members: [b.id, e.id, uid()] })).id, t2 = (await a.rpc('tag_save', { p_name: '同事', p_color: 11 })).id
  await a.rpc('people_sort', { p_kind: 'tag', p_ids: [t2, t1] }); assert.deepEqual((await a.rpc('contacts')).tags.map((x) => [x.name, x.color, x.n]), [['同事', 11, 0], ['畫師', 3, 2]])
  assert.deepEqual(await b.rpc('tag_drop', { p_id: t1 }), { removed: false }); assert.deepEqual(await a.rpc('tag_drop', { p_id: t2 }), { removed: true })
  ok('分組整串搬動也不會超過四層；順序只排得動自己的')

  // ---------- 共同暱稱與共同日子的提議 ----------
  await quiet(); await b.rpc('pair_nick', { p_friend: a.id, p_action: 'offer', p_nick: '月光同盟' })
  assert.deepEqual((await pushes(a)).map((x) => [x.title, x.body, x.url]), [['阿落', '想和你用同一個共同暱稱', '/link/social/friend=' + b.id]])
  r = await friend(a, b); assert.deepEqual([r.nick, r.want, r.want_mine], ['', '月光同盟', false]); assert.equal((await friend(b, a)).want_mine, true)
  await a.rpc('pair_nick', { p_friend: b.id, p_action: 'accept' }); assert.equal((await pushes(a)).length, 0, '回應過就把通知收回')
  r = await friend(b, a); assert.deepEqual([r.nick, r.want], ['月光同盟', '']); assert.ok(r.nick_at)
  const day = (who, to, action, id, data) => who.rpc('day', { p_friend: to.id, p_action: action, p_id: id ?? null, p_data: data ?? {} })
  const tz = (n = 0) => { const t = new Date(Date.now() + 8 * 36e5 + n * 864e5); return t.toISOString().slice(0, 10) }
  const back = (y, n = 0) => { const t = tz(n); return +t.slice(0, 4) - y + (t.slice(4) === '-02-29' ? '-02-28' : t.slice(4)) }
  const met = (await day(a, b, 'save', null, { title: '第一次見面', day: back(3), yearly: true, shared: true, remind: 0 })).id
  assert.deepEqual((await pushes(b)).map((x) => x.body), ['想和你一起記住一個日子'])
  assert.equal((await friend(b, a)).days.find((x) => x.id === met).state, 'wait'); await day(b, a, 'accept', met); assert.equal((await pushes(b)).length, 0)
  await day(a, b, 'save', met, { title: '第一次見面', day: back(3), yearly: true, shared: true, remind: 3 }); assert.equal((await friend(b, a)).days[0].state, 'ok', '只改提醒不用再同意一次')
  await day(a, b, 'save', met, { title: '第一次一起看海', day: back(3), yearly: true, shared: true, remind: 0 }); assert.equal((await friend(b, a)).days[0].state, 'wait', '內容改了要重新同意')
  await day(b, a, 'accept', met); await day(a, b, 'save', null, { title: '偷偷準備生日禮物', day: tz(3), remind: 3 })
  assert.ok(!JSON.stringify(await friend(b, a)).includes('生日禮物'))
  ok('共同暱稱與共同日子：對方要同意、通知回應後收回、只改提醒不用重來')

  // ---------- 提醒 ----------
  await quiet(); const remind = async (t) => (await one(`select public.warmth_link__day_remind(${t ? `date '${t}'` : ''}) v`))
  assert.equal(await remind(), 3); assert.equal(await remind(), 0, '同一天重跑不會再吵一次')
  assert.deepEqual((await pushes(b)).map((x) => [x.title, x.body, x.url]), [['第一次一起看海', '和藍瀨，今天滿 3 年', '/link/social/friend=' + a.id]])
  assert.deepEqual((await pushes(a)).map((x) => [x.title, x.body]).sort(), [['偷偷準備生日禮物', '和落落，還有 3 天'], ['第一次一起看海', '和落落，今天滿 3 年']].sort(), '名字用自己寫的備註')
  assert.equal(await one("select public.warmth_link__day_next('2024-02-29', true, '2027-02-01')::text v"), '2027-02-28')
  assert.equal(await one("select public.warmth_link__day_next('2024-02-29', true, '2027-03-01')::text v"), '2028-02-29')
  assert.equal(await one("select public.warmth_link__day_next('2024-02-29', false, '2027-03-01')::text v"), null)
  assert.equal(await one("select public.warmth_link__day_next('2030-01-05', true, '2027-03-01')::text v"), '2030-01-05', '還沒開始的日子不會提早過')
  ok('紀念日提醒：兩個人的都通知、自己的只通知自己、不重複、二月二十九日')

  // ---------- 時間軸 ----------
  const line = (who, to, before) => who.rpc('timeline', { p_friend: to.id, ...(before ? { p_before: before } : {}) })
  await db.query(`insert into public.warmth_mini_kinds(app, kind, post, edit, lose, hide, marks, agree, history, most, body, data) values ('memory','memory','any','any','any','no','{"agree":{}}',true,true,2000,4000,6000) on conflict do nothing`)
  const put = (who, app, kind, item) => { const id = uid(); return who.rpc('mini_put', { p_room: ab, p_app: app, p_kind: kind, p_id: id, p_item: item }).then(() => id) }
  const mem = await put(a, 'memory', 'memory', { title: '一起看了花火', data: { date: '2026-08-12' } })
  const album = await put(b, 'album', 'album', { title: '夏天的照片' }); await put(a, 'album', 'photo', { parent: album, title: 'x' })
  await put(a, 'travel', 'trip', { title: '花蓮三天', data: { start: '2026-05-01', end: '2026-05-03' } }); await put(a, 'travel', 'trip', { title: '還沒去的京都', data: { start: '2999-01-01' } })
  await put(a, 'trail', 'step', { title: '壞掉的日期', data: { date: '2026-02-31' } }); await put(a, 'travel', 'trip', { title: '還沒定日期的旅行', data: {} }); await put(a, 'album', 'album', { title: '空的相冊' })
  const rough = {}; for (const [title, date, r] of [['記得哪一年', '2019'], ['那年夏天', '2019', '夏天'], ['記得幾月', '2019-08'], ['不記得了', null]]) { rough[title] = await put(a, 'memory', 'memory', { title, data: { date, rough: r || null } }); await b.rpc('mini_mark', { p_id: rough[title], p_kind: 'agree', p_value: true }) }
  await a.call('send', ab, 'text', '聊天裡的祕密')
  let t = await line(a, b); const titles = (x) => x.items.map((i) => i.title || i.k)
  assert.ok(!titles(t).includes('一起看了花火'), '還沒兩個人都同意的不算共同記憶'); assert.ok(!titles(t).includes('還沒去的京都'), '還沒到的不在時間軸')
  await b.rpc('mini_mark', { p_id: mem, p_kind: 'agree', p_value: true })
  t = await line(a, b); for (const x of ['一起看了花火', '夏天的照片', '花蓮三天', '壞掉的日期', '月光同盟', '第一次一起看海', 'friend']) assert.ok(titles(t).includes(x), x)
  const it = (title) => t.items.find((x) => x.title === title); assert.equal(it('夏天的照片').n, 1); assert.deepEqual([it('一起看了花火').day, it('一起看了花火').about], ['2026-08-12', null])
  assert.deepEqual(['記得哪一年', '那年夏天', '記得幾月'].map((x) => [it(x).day, it(x).about]), [['2019-01-01', '這一年'], ['2019-07-01', '夏天'], ['2019-08-01', '8 月']], '只記得大概的，不假裝知道是哪一天'); assert.equal(it('不記得了').about, '不記得哪天')
  for (const x of ['還沒定日期的旅行', '空的相冊']) assert.ok(!titles(t).includes(x), x)
  assert.ok(!JSON.stringify(t).includes('祕密'), '時間軸沒有聊天內容'); t.items.forEach((x, i) => assert.ok(!i || new Date(x.at) <= new Date(t.items[i - 1].at), '新的在上面'))
  await day(a, b, 'save', null, { title: '只有我記得', day: '2026-01-02', kind: 'event' }); assert.ok(titles(await line(a, b)).includes('只有我記得')); assert.ok(!titles(await line(b, a)).includes('只有我記得'))
  await db.query("insert into public.warmth_link_days(a, b, author, kind, title, day, shared) select least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid), $1, 'event', '第 ' || i || ' 件事', date '2020-01-01' + i, true from generate_series(1, 90) i", [a.id, b.id])
  let all = [], next = null, pages = 0; do { const x = await line(b, a, next); all = all.concat(x.items); next = x.more ? { at: x.items.at(-1).at, id: x.items.at(-1).id } : null; pages++ } while (next && pages < 9)
  assert.equal(pages, 3); assert.equal(new Set(all.map((x) => x.id)).size, all.length, '翻頁不重複'); assert.equal(all.filter((x) => /件事/.test(x.title || '')).length, 90, '翻頁不漏')
  await fails(line(e, b), 'LINK_NOT_FRIEND'); await fails(line(a, b, { at: '不是時間' }), 'LINK_BAD')
  ok('時間軸只有兩個人都看得到的事；一頁一頁翻不漏不重')

  // ---------- 群聊清單與成員 ----------
  let gs = await a.rpc('groups'); assert.deepEqual(gs.groups.map((x) => [x.name, x.n, x.mine]), [['週末讀書會', 3, true]]); assert.deepEqual(gs.groups[0].people.sort(), [a.id, b.id, c.id].sort())
  const face = gs.people.find((x) => x.id === b.id); assert.ok(face.avatar); assert.equal((await a.rpc('groups', { p_known: { [b.id]: face.face } })).people.find((x) => x.id === b.id).avatar, null)
  assert.deepEqual((await e.rpc('groups')).groups, [])
  const roster = (who, room = g) => who.rpc('roster', { p_room: room })
  await fails(roster(e), 'LINK_FORBIDDEN'); await fails(roster(a, ab), 'LINK_BAD'); await fails(roster(a, uid()), 'LINK_FORBIDDEN')
  await a.rpc('invite', { p_room: g, p_ids: [e.id] }).catch(() => db.query('insert into public.warmth_link_members(room_id, user_id) values ($1, $2)', [g, e.id]))
  await db.query('insert into public.warmth_link_members(room_id, user_id) values ($1, $2)', [g, kid.id])
  const of = async (who, x) => (await roster(who)).people.find((m) => m.id === x.id)
  let m = await of(e, b); assert.deepEqual([m.state, m.add, m.handle], ['none', true, null]); assert.equal((await of(e, a)).state, 'friend'); assert.equal((await of(e, e)).state, 'self')
  await b.rpc('privacy', { p_options: { group: false } }); assert.equal((await of(e, b)).add, false, '對方不給群裡的人加'); await b.rpc('privacy', { p_options: { group: true } })
  assert.equal((await of(e, kid)).add, false, '受保護的帳號不能從群裡加')
  await b.rpc('block', { p_user: e.id }); m = await of(e, b); assert.deepEqual([m.state, m.add], ['none', true], '被封鎖不會從這裡看出來'); assert.equal((await e.rpc('apply', { p_user: b.id })).state, 'pending_out')
  assert.equal((await of(b, e)).state, 'blocked'); assert.ok(!(await b.rpc('groups')).groups.find((x) => x.id === g).people.includes(e.id), '封鎖的人不會出現在拼圖裡')
  assert.equal((await e.rpc('apply', { p_user: c.id, p_note: '群裡看到你' })).state, 'pending_out'); assert.equal((await of(e, c)).state, 'pending_out'); assert.equal((await of(c, e)).state, 'pending_in')
  assert.equal((await inbox(c, e)).source.ref, '週末讀書會')
  ok('群聊清單與成員關係：不在群裡看不到、尊重對方設定、封鎖不外洩')

  // ---------- 被刪除與被封鎖看起來一樣 ----------
  await b.rpc('unfriend', { p_friend: a.id }); const gone = await friend(a, b); assert.equal(gone.state, 'gone'); assert.equal(gone.room, ab); assert.equal(gone.memo, undefined)
  assert.deepEqual(await friend(b, a), { state: 'none' }, '刪掉對方的人自己這邊什麼都不留')
  await fails(line(a, b), 'LINK_NOT_FRIEND'); assert.equal(await one('select count(*)::int v from public.warmth_link_days where author = $1', a.id), 0, '兩個人的日子跟著刪掉')
  await c.rpc('block', { p_user: a.id }); assert.deepEqual(Object.keys(await friend(a, c)).sort(), Object.keys(gone).sort()); assert.equal((await friend(a, c)).state, 'gone'); assert.deepEqual(await friend(c, a), { state: 'blocked' })
  ok('被刪除和被封鎖長得一樣')

  // ---------- 再加一次：被刪的可以重新申請；被封鎖的看起來也一樣，但對方什麼都收不到 ----------
  await quiet(); await db.query('delete from warmth_link_looks'); await b.rpc('privacy', { p_options: { auto: true, group: false } })
  for (const p of [b, c]) { assert.equal((await a.rpc('apply', { p_user: p.id, p_note: '還在嗎' })).state, 'pending_out', '對方開著直接通過也要自己決定'); assert.equal((await friend(a, p)).asked, true) }
  assert.deepEqual([(await inbox(b, a)).source.by, (await inbox(b, a)).note], ['again', '還在嗎']); assert.equal((await pushes(b)).length, 1)
  assert.equal((await inbox(c, a)), undefined); assert.equal((await pushes(c)).length, 0); assert.ok(!(await c.rpc('requests')).handled.some((x) => x.from.id === a.id))
  const sent = (await a.rpc('requests')).outgoing.filter((x) => [b.id, c.id].includes(x.to.id) && x.status === 'pending'); assert.equal(sent.length, 2); assert.deepEqual(Object.keys(sent[0]).sort(), Object.keys(sent[1]).sort())
  for (const x of sent) await a.rpc('request_note', { p_id: x.id, p_body: '想跟你道歉' })
  assert.equal((await pushes(c)).length, 0); assert.equal((await a.rpc('apply', { p_user: c.id, p_note: '再一次' })).state, 'pending_out'); assert.equal((await a.rpc('requests')).outgoing.filter((x) => x.to.id === c.id && x.status === 'pending').length, 1, '重送不會變兩筆')
  await c.rpc('unblock', { p_user: a.id }); assert.ok(!(await c.rpc('requests')).handled.some((x) => x.from.id === a.id && x.status === 'declined'), '解除封鎖之後也不會冒出一則沒看過的申請')
  await b.rpc('unfriend', { p_friend: c.id }); await c.rpc('apply', { p_user: b.id }); assert.equal((await friend(b, c)).state, 'pending_in', '刪掉對方的人看到的是一則新的申請')
  await b.rpc('respond', { p_id: (await inbox(b, a)).id, p_accept: true }); assert.equal((await friend(a, b)).state, 'friend'); assert.equal((await friend(a, b)).room, ab, '聊天室接回原來那一個')
  // 申請還在等的時候被封鎖：申請的人那邊不會突然不見
  const g1 = await join('等回覆'); await ask(g1, a, '你好'); await a.rpc('block', { p_user: g1.id }); assert.deepEqual((await g1.rpc('requests')).outgoing.map((x) => x.status), ['pending']); assert.equal((await friend(g1, a)).state, 'pending_out')
  await a.rpc('unblock', { p_user: g1.id }); assert.ok(!(await a.rpc('requests')).handled.some((x) => x.from.id === g1.id))
  // 婉拒之後對方繼續寫：寫得進去、不吵人；反悔之後看得到
  const g2 = await join('還在寫'); await ask(g2, a, '我是還在寫'); r = await inbox(a, g2); await a.rpc('request_note', { p_id: r.id, p_body: '哪位' }); await a.rpc('respond', { p_id: r.id, p_accept: false }); await quiet()
  await g2.rpc('request_note', { p_id: r.id, p_body: '上次一起排隊的' }); assert.equal((await pushes(a)).length, 0); assert.equal((await g2.rpc('requests')).outgoing[0].notes.length, 2)
  await a.rpc('respond', { p_id: r.id, p_accept: false, p_opts: { undo: true } }); assert.equal((await inbox(a, g2)).notes.at(-1).body, '上次一起排隊的')
  ok('再加一次好友：被刪、被封鎖、被婉拒，申請的人看到的都是等待回覆')
})

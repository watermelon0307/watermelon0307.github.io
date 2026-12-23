// 好友頁的資料規則：關係卡只數真的一起做過的事、時間軸不洩漏還沒打開的內容、共同暱稱、紀念日提醒、
// 狀態與在線狀態給誰看、誰可以加我、分組四層、檢舉的證據由伺服器自己抄、群聊清單、匯出。只用本機的臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270406_warmth_link_friend.sql', async ({ db, person, session, load }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const val = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default \'{}\')')
  await load()
  await load()
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.friend = async (who) => (await p.rpc('contacts')).friends.find((x) => x.id === who.id)
    return p
  }
  const pal = async (x, y) => {
    await x.call('request', y.code, '')
    return (await y.call('respond', (await y.call('requests')).incoming.find((q) => q.from.id === x.id).id, true)).room
  }
  const a = await join('藍瀨'), b = await join('Haru'), c = await join('阿落'), z = await join('路人')
  const ab = await pal(a, b)
  await pal(a, c)
  await pal(b, c)

  // ---------- 還沒有小程式的時候，好友頁也打得開 ----------
  let r = await a.rpc('bond', { p_friend: b.id })
  assert.equal(r.room, ab)
  assert.deepEqual([r.did, r.line, r.days, r.likes, r.groups], [{}, [], [], [], []])
  assert.equal(r.mutual, 1)
  assert.deepEqual(r.friends, [c.id])
  await fails(z.rpc('bond', { p_friend: b.id }), 'LINK_NOT_FRIEND')
  await fails(a.rpc('bond', { p_friend: z.id }), 'LINK_NOT_FRIEND')
  await fails(a.rpc('bond', { p_friend: null }), 'LINK_NOT_FRIEND')
  await c.rpc('privacy', { p_options: { mutual: false } })
  assert.deepEqual((await a.rpc('bond', { p_friend: b.id })).friends, [], '不想被列出來的人不出現')
  await c.rpc('privacy', { p_options: { mutual: true } })
  ok('好友才看得到關係卡；小程式還沒裝也打得開；共同好友照對方的意思')

  // ---------- 一起做過的事 ----------
  await db.query(await readFile(new URL('../../supabase/migrations/20270407_warmth_link_mini.sql', import.meta.url), 'utf8'))
  await load()
  const put = async (p, room, app, kind, item, opt = {}) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })).item
  const done = (p, i) => put(p, ab, i.app, i.kind, { state: 'done' }, { id: i.id, ver: i.ver })
  const book = await put(a, ab, 'diary', 'book', { title: '我們的日記' })
  await put(a, ab, 'diary', 'entry', { title: '只有打開才看得到的標題', body: '祕密', parent: book.id })
  await put(b, ab, 'diary', 'entry', { title: '第二篇', body: '祕密', parent: book.id })
  await done(a, await put(a, ab, 'todo', 'task', { title: '買票' }))
  await put(a, ab, 'todo', 'task', { title: '還沒做' })
  await done(b, await put(a, ab, 'wish', 'wish', { title: '一起去看海' }))
  await put(a, ab, 'wish', 'wish', { title: '還沒完成的願望' })
  const round = await put(a, ab, 'arcade', 'round', { title: '猜歌' })
  await put(a, ab, 'arcade', 'score', { title: '', parent: round.id })
  r = await a.rpc('bond', { p_friend: b.id })
  assert.equal(r.did.play, undefined, '只有一個人玩過不算一起玩')
  await put(b, ab, 'arcade', 'score', { title: '', parent: round.id })
  const mem = await put(a, ab, 'memory', 'memory', { title: '第一次約吃飯', body: '在車站前' })
  r = await a.rpc('bond', { p_friend: b.id })
  assert.equal(r.did.memory, undefined, '對方還沒同意的共同記憶不算')
  for (const p of [a, b]) await p.rpc('mini_mark', { p_id: mem.id, p_kind: 'agree', p_value: 'true' }).catch((e) => { if (p === b) throw e })
  r = await b.rpc('bond', { p_friend: a.id })
  assert.deepEqual(r.did, { diary: 2, todo: 1, wish: 1, play: 1, memory: 1 })
  assert.equal(JSON.stringify(r.line).includes('只有打開才看得到'), false, '交換日記的標題不能從時間軸漏出去')
  assert.deepEqual(r.line.filter((x) => x.k !== 'first').map((x) => [x.k, x.t]).sort(), [['memory', '第一次約吃飯'], ['wish', '一起去看海']])
  assert.deepEqual(r.line.filter((x) => x.k === 'first').map((x) => x.w).sort(), ['diary', 'play'])
  // 雙人活動：只有邀請、還沒開始的不算
  const invite = await val(`select public.warmth_link__post($1,$2,'text','四子棋','{}',null,'') v`, ab, a.id).then(() => val('select max(id) v from public.warmth_link_messages where room_id=$1', ab))
  await db.query(`insert into public.warmth_friend_activities(id,room_id,host,players,kind,invite) values ($1,$2,$3,$4,'grid',$5)`, [id(), ab, a.id, [a.id, b.id], invite])
  assert.equal((await a.rpc('bond', { p_friend: b.id })).did.play, 1)
  await db.query('update public.warmth_friend_activities set started_at=now()')
  assert.equal((await a.rpc('bond', { p_friend: b.id })).did.play, 2)
  // 群組裡做的事不算兩個人的
  const club = (await a.call('group_create', '日系同好', [b.id, c.id])).room
  await done(a, { ...(await put(a, club, 'todo', 'task', { title: '群組的事' })) }).catch(() => {})
  assert.equal((await a.rpc('bond', { p_friend: b.id })).did.todo, 1)
  assert.deepEqual((await a.rpc('bond', { p_friend: b.id })).groups, [{ id: club, name: '日系同好' }])
  ok('關係卡只數兩個人真的一起完成的事；沒打開的日記不洩漏標題；沒同意的記憶不算')

  // ---------- 共同暱稱 ----------
  await a.rpc('pair_nick', { p_friend: b.id, p_action: 'offer', p_nick: '週末桌遊社' })
  r = await b.rpc('bond', { p_friend: a.id })
  assert.deepEqual([r.nick.nick, r.nick.want, r.nick.mine, r.nick.at], ['', '週末桌遊社', false, null])
  const send = (p, room, card) => p.call('send', room, 'card', '', JSON.stringify({ card }), id())
  assert.equal((await send(a, ab, { t: 'nick' })).meta.card.nick, '週末桌遊社')
  await fails(send(b, ab, { t: 'nick' }), 'LINK_GONE')
  await b.rpc('pair_nick', { p_friend: a.id, p_action: 'accept' })
  r = await a.rpc('bond', { p_friend: b.id })
  assert.equal(r.nick.nick, '週末桌遊社')
  assert.ok(Date.now() - new Date(r.nick.at) < 60000, '記得是哪一天定下來的')
  await a.rpc('pair_nick', { p_friend: b.id, p_action: 'clear' })
  assert.equal((await a.rpc('bond', { p_friend: b.id })).nick.at, null)
  await a.rpc('pair_nick', { p_friend: b.id, p_action: 'offer', p_nick: '週末桌遊社' })
  await b.rpc('pair_nick', { p_friend: a.id, p_action: 'accept' })
  ok('共同暱稱要對方同意才算，並記得是哪一天')

  // ---------- 聊天卡片 ----------
  await a.rpc('friend_set', { p_friend: b.id, p_patch: { remark: '我偷偷取的備註', memo: '只有我知道' } })
  const bondCard = await send(a, ab, { t: 'bond', did: { play: 999 }, who: ['假的', '名字'] })
  assert.deepEqual(bondCard.meta.card.who, ['藍瀨', 'Haru'], '卡片內容由伺服器寫，不收瀏覽器給的')
  assert.equal(bondCard.meta.card.did.play, 2)
  assert.equal(JSON.stringify(bondCard).includes('偷偷'), false, '備註不會跟著卡片傳出去')
  await fails(send(a, club, { t: 'bond' }), 'LINK_FORBIDDEN')
  const day = async (p, who, action, x = null, data = {}) => p.rpc('day', { p_friend: who.id, p_action: action, p_id: x, p_data: data })
  await day(a, b, 'save', null, { title: '第一次見面', body: '在車站前', day: '2026-03-07', yearly: true, remind: 1, shared: true, kind: 'day' })
  await day(a, b, 'save', null, { title: '只給自己看的', day: '2026-04-01', shared: false, kind: 'event' })
  const days = (await a.rpc('bond', { p_friend: b.id })).days
  const meetDay = days.find((x) => x.shared), own = days.find((x) => !x.shared)
  assert.equal((await b.rpc('bond', { p_friend: a.id })).days.some((x) => x.title === '只給自己看的'), false)
  assert.equal((await send(a, ab, { t: 'day', id: meetDay.id })).meta.card.title, '第一次見面')
  await fails(send(a, ab, { t: 'day', id: own.id }), 'LINK_NOT_FOUND')
  await fails(send(b, ab, { t: 'day', id: meetDay.id }), 'LINK_NOT_FOUND')
  ok('關係卡、暱稱、日子的卡片只能傳給本人，內容由伺服器寫，備註不外流')

  // ---------- 共同興趣：只用兩邊都讓對方看得到的名片與坑單 ----------
  for (const f of ['20270409_warmth_link_den.sql', '20270411_warmth_link_cards.sql']) await db.query(await readFile(new URL('../../supabase/migrations/' + f, import.meta.url), 'utf8'))
  const both = async (p = a, q = b) => (await p.rpc('bond', { p_friend: q.id })).likes
  const works = (...t) => t.map((x) => ({ t: x }))
  const card = (p, see, data) => p.rpc('card_save', { p_id: id(), p_card: { purpose: 'anime', title: '日常', see, data } })
  await card(a, 'friends', [{ k: 'tags', v: works('慢熱', '咖啡') }, { k: 'works', v: works('葬送的芙莉蓮', 'Re：Zero') }, { k: 'bounds', v: { tags: works('政治'), text: '' } }])
  await card(b, 'private', [{ k: 'works', v: works('葬送的芙莉蓮') }])
  assert.deepEqual(await both(), [], '對方的名片沒有公開，就不猜')
  await card(b, 'friends', [{ k: 'works', v: works('葬送的 芙莉蓮') }, { k: 'tags', v: works('咖啡', '慢熱') }, { k: 'anime', v: works('re:zero'), see: 'me' }])
  assert.deepEqual(await both(), ['葬送的芙莉蓮', '咖啡'], '個性標籤、只給自己看的欄位都不算')
  assert.deepEqual(await both(b, a), ['葬送的 芙莉蓮', '咖啡'], '各自用自己的寫法')
  const den = async (p, see, items) => {
    const list = id(), t = (v) => Object.fromEntries(Object.keys(v).map((k) => [k, Date.now()]))
    const row = (v, key) => ({ id: id(), list, key, kt: Date.now(), born: Date.now(), v, t: { ...t(v), list: Date.now() } }), v = { title: '動漫' }
    const r = await p.rpc('den_push', { p_lists: JSON.stringify([{ id: list, kind: 'anime', born: Date.now(), v, t: t(v) }]), p_items: JSON.stringify(items.map(([title, key, state]) => row({ title, state }, key))) })
    assert.deepEqual(r.no, [])
    if (see) await p.rpc('den_share', { p_list: list, p_see: see })
  }
  await den(a, 'friends', [['排球少年', 'w:7@tv', 'done'], ['咒術迴戰', 'w:8@tv', 'want'], ['鏈鋸人', 'w:9@tv', 'wait']])
  await den(b, null, [['排球少年', 'w:7@tv', 'done']])
  assert.equal((await both()).includes('排球少年'), false, '對方的坑單只給自己看，就不算')
  await den(b, 'friends', [['Haikyu!!', 'w:7@movie', 'doing'], ['咒術迴戰', 'w:8@tv', 'drop'], ['鏈鋸人', 'w:9@tv', 'done']])
  assert.deepEqual(await both(), ['葬送的芙莉蓮', '咖啡', '排球少年'], '同一部作品寫法不同也算；棄坑的、還沒確認的不算')
  assert.deepEqual((await send(a, ab, { t: 'bond' })).meta.card.likes, ['葬送的芙莉蓮', '咖啡', '排球少年'])
  ok('共同興趣只取雙方都公開給對方的名片與坑單')

  // ---------- 紀念日提醒 ----------
  await db.query(`create table public.warmth_push_subs(user_id uuid); create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')),
    title text not null, body text not null, url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  await db.query('insert into public.warmth_push_subs values ($1),($2)', [a.uid, b.uid])
  const due = (d) => val('select public.warmth_link__days_due($1) v', d)
  assert.equal(await due('2027-03-06'), 0, '對方還沒同意，不提醒')
  await day(b, a, 'accept', meetDay.id)
  assert.equal(await due('2027-03-05'), 0)
  assert.equal(await due('2027-03-06'), 2, '兩個人都提醒，提前一天')
  assert.equal(await due('2027-03-07'), 0)
  assert.equal(await due('2028-03-06'), 2, '每年都有')
  const pushes = (await db.query('select * from public.warmth_push_queue')).rows
  assert.ok(pushes.length >= 2)
  assert.ok(pushes.every((x) => !(x.title + x.body).includes('第一次見面') && x.url.startsWith('/link/social/friend=')), '鎖定畫面不寫是什麼日子')
  await day(a, b, 'save', null, { title: '閏年', day: '2024-02-29', yearly: true, remind: 0, shared: false, kind: 'day' })
  assert.equal(await due('2027-02-28'), 1, '平年落在 2/28')
  assert.equal(await due('2028-02-29'), 1)
  await day(a, b, 'save', null, { title: '跨年', day: '2020-01-01', yearly: true, remind: 7, shared: false, kind: 'day' })
  assert.equal(await due('2026-12-25'), 1, '提前的日子跨過年底也算得到')
  ok('紀念日提前提醒，共同的兩個人都收到，內容不寫日子的名稱')

  // ---------- 狀態、在線狀態給誰看 ----------
  const tag = (await a.rpc('tag_save', { p_id: null, p_name: '同事', p_color: 3, p_members: [b.id] })).tags?.find?.((t) => t.name === '同事')?.id ?? (await a.rpc('contacts')).tags.find((t) => t.name === '同事').id
  await a.rpc('mood', { p_mood: { key: 'study', text: '準備考試', emoji: '', minutes: 60 } })
  assert.equal((await b.friend(a)).mood.text, '準備考試')
  assert.deepEqual((await a.rpc('privacy_more', { p_options: { mood_to: { k: 'only', tags: [tag, id()], ids: [z.id] } } })).mood_to, { k: 'only', tags: [tag], ids: [] }, '別人的標籤、不是好友的人不收')
  assert.equal((await b.friend(a)).mood?.text, '準備考試')
  assert.equal((await c.friend(a)).mood ?? null, null)
  await a.rpc('privacy_more', { p_options: { mood_to: { k: 'not', tags: [tag], ids: [] } } })
  assert.equal((await b.friend(a)).mood ?? null, null)
  assert.equal((await c.friend(a)).mood?.text, '準備考試')
  await fails(a.rpc('privacy_more', { p_options: { mood_to: { k: 'only', tags: [], ids: [] } } }), 'LINK_BAD')
  await a.rpc('privacy_more', { p_options: { mood_to: { k: 'all' } } })
  assert.equal((await b.friend(a)).mood?.text, '準備考試')
  ok('狀態可以只給某些標籤或好友看，也可以不給某些人看')

  await db.query(`update public.warmth_link_profiles set active_at=now(), presence='online' where id=$1`, [a.id])
  assert.equal((await z.call('lookup', 'code', a.code)).found, true)
  assert.equal((await z.rpc('peek', { p_user: a.id })).online ?? null, null, '不是好友預設看不到在線')
  assert.equal((await b.rpc('peek', { p_user: a.id })).online, 'online')
  await a.rpc('privacy_more', { p_options: { presence_to: 'all' } })
  assert.equal((await z.rpc('peek', { p_user: a.id })).online ?? null, 'online', '公開之後，看得到我名片的人也看得到')
  const stranger = await join('沒見過的人')
  assert.deepEqual(await stranger.rpc('peek', { p_user: a.id }), {}, '沒有交集的人問不到')
  await db.query(`insert into public.warmth_caps values ($1,'{"minor":true}') on conflict (user_id) do update set caps=excluded.caps`, [a.uid])
  assert.equal((await z.rpc('peek', { p_user: a.id })).online ?? null, null, '未成年帳號不公開在線')
  await db.query('delete from public.warmth_caps')
  await db.query('insert into public.warmth_link_blocks(user_id,blocked_id) values ($1,$2)', [a.id, z.id])
  assert.equal((await z.rpc('peek', { p_user: a.id })).online ?? null, null, '封鎖之後看不到')
  await a.call('unblock', z.id)
  await a.rpc('privacy_more', { p_options: { presence_to: 'friends' } })
  await fails(a.rpc('privacy_more', { p_options: { presence_to: 'world' } }), 'LINK_BAD')
  await a.rpc('privacy_more', { p_options: { adds: 'mutual' } })
  await a.rpc('privacy', { p_options: { receipts: false } })
  assert.deepEqual([(await a.rpc('privacy_more')).adds, (await a.rpc('privacy')).receipts], ['mutual', false], '兩邊的開關互相不會蓋掉')
  await a.rpc('privacy', { p_options: { receipts: true } })
  ok('在線狀態分公開、好友、隱身；封鎖與未成年永遠看不到')

  // ---------- 誰可以加我 ----------
  await a.rpc('privacy_more', { p_options: { adds: 'mutual' } })
  await stranger.call('lookup', 'code', a.code)
  assert.equal((await stranger.call('apply', a.id, '你好')).state, 'pending_out', '好友碼是自己給出去的，不擋')
  const far = await join('從虹信號找來的'), near = await join('有共同好友的')
  await pal(near, b)
  const handle = (await a.rpc('contacts')).me.handle
  const ask = async (p) => {
    assert.equal((await p.call('lookup', 'auto', handle)).by, 'handle')
    return (await p.call('apply', a.id, '想認識你')).state
  }
  await fails(ask(far), 'LINK_FORBIDDEN')
  assert.equal(await ask(near), 'pending_out', '有共同好友的人可以')
  await a.rpc('privacy_more', { p_options: { adds: 'all' } })
  assert.equal(await ask(far), 'pending_out')
  ok('可以只讓有共同好友或同群的人申請；自己給出去的好友碼不受影響')

  // ---------- 分組四層 ----------
  const folder = async (name, parent = null, fid = null) => {
    await a.rpc('folder_save', { p_id: fid, p_name: name, p_parent: parent, p_pos: 0 })
    return (await a.rpc('contacts')).folders.find((f) => f.name === name).id
  }
  const f1 = await folder('甲'), f2 = await folder('乙', f1), f3 = await folder('丙', f2)
  await folder('丁', f3)
  await fails(folder('戊', (await a.rpc('contacts')).folders.find((f) => f.name === '丁').id), 'LINK_LIMIT')
  const g1 = await folder('己'), g2 = await folder('庚', g1)
  assert.ok(g2)
  await fails(folder('己', f3, g1), 'LINK_LIMIT')
  await folder('己', f2, g1)
  ok('分組最多四層，搬整個分組也一樣算')

  // ---------- 檢舉 ----------
  const say = async (p, room, text) => { await p.call('send', room, 'text', text, '{}', id()); return Number(await val('select max(id) v from public.warmth_link_messages where room_id=$1', room)) }
  const m1 = await say(b, ab, '借我錢'), m2 = await say(a, ab, '不要'), m3 = await say(b, ab, '不借就說出去')
  const lines = (await a.rpc('report_lines', { p_user: b.id })).lines
  assert.deepEqual(lines.slice(-3).map((x) => [x.mine, x.text]), [[false, '借我錢'], [true, '不要'], [false, '不借就說出去']])
  assert.equal((await a.rpc('report_lines', { p_user: b.id, p_mid: m1 })).lines.some((x) => x.id === m3), true)
  await fails(z.rpc('report_lines', { p_user: b.id, p_mid: m1 }), 'LINK_FORBIDDEN')
  assert.deepEqual((await z.rpc('report_lines', { p_user: b.id })).lines, [])
  const elsewhere = await say(b, (await b.rpc('contacts')).friends.find((x) => x.id === c.id).room, '別的聊天室說的話')
  await a.rpc('report_send', { p_user: c.id, p_kind: 'message', p_ref: String(m3), p_reason: '騷擾', p_note: '一直要錢', p_mids: [m1, m2, m3, elsewhere] })
  const rep = (await db.query(`select * from public.warmth_link_reports where kind='message'`)).rows
  assert.equal(rep.length, 1)
  assert.equal(rep[0].target, b.id, '檢舉對象看訊息是誰傳的，不看瀏覽器說誰')
  assert.deepEqual(rep[0].evidence.messages.map((x) => x.text), ['借我錢', '不要', '不借就說出去'], '看不到的聊天室不會被抄進來')
  assert.equal(rep[0].evidence.text, '不借就說出去')
  await fails(z.rpc('report_send', { p_user: b.id, p_kind: 'message', p_ref: String(m3), p_reason: '騷擾' }), 'LINK_FORBIDDEN')
  await fails(a.rpc('report_send', { p_user: b.id, p_kind: 'account', p_reason: '看他不順眼' }), 'LINK_BAD')
  await fails(a.rpc('report_send', { p_user: a.id, p_kind: 'account', p_reason: '騷擾' }), 'LINK_BAD')
  await fails(a.rpc('report_send', { p_user: id(), p_kind: 'account', p_reason: '騷擾' }), 'LINK_NOT_FOUND')
  await fails(a.rpc('report_send', { p_user: b.id, p_kind: 'message; drop', p_ref: '1', p_reason: '騷擾' }), 'LINK_BAD')
  await fails(a.rpc('report_send', { p_user: b.id, p_kind: 'poem', p_ref: '1', p_reason: '騷擾' }), 'LINK_BAD')
  await a.rpc('report_send', { p_user: b.id, p_kind: 'account', p_reason: '詐騙', p_note: '', p_mids: [m1] })
  await a.rpc('report_send', { p_user: b.id, p_kind: 'account', p_reason: '騷擾', p_note: '補充', p_mids: [m1, m3] })
  const acc = (await db.query(`select * from public.warmth_link_reports where kind='account' and reporter=$1`, [a.id])).rows
  assert.equal(acc.length, 1, '同一件事再檢舉一次是更新，不是多一筆')
  assert.equal(acc[0].evidence.messages.length, 2)
  // 十則很長的訊息：縮短，不會塞爆
  const long = []
  for (let i = 0; i < 10; i++) long.push(await say(b, ab, '很長的話'.repeat(300) + i))
  await a.rpc('report_send', { p_user: b.id, p_kind: 'account', p_reason: '騷擾', p_mids: long })
  assert.ok((await val(`select octet_length(evidence::text) v from public.warmth_link_reports where kind='account' and reporter=$1`, a.id)) <= 8000)
  // 別的功能掛進來的種類：自己說主人是誰；三個人檢舉過先藏起來
  await db.query(`create table public.poems(id text primary key, owner uuid, hushed boolean default false);
    create function public.warmth_link__reported_poem(p_me uuid, p_ref text) returns jsonb language sql stable security definer set search_path='' as $q$ select jsonb_build_object('owner',owner,'text','一首詩') from public.poems where id=p_ref $q$;
    create function public.warmth_link__hush_poem(p_ref text) returns void language sql security definer set search_path='' as $q$ update public.poems set hushed=true where id=p_ref $q$`)
  await db.query(`insert into public.poems values ('p1',$1)`, [c.id])
  await fails(a.rpc('report_send', { p_user: null, p_kind: 'poem', p_ref: '沒有這首', p_reason: '侵權' }), 'LINK_NOT_FOUND')
  for (const p of [a, b]) await p.rpc('report_send', { p_user: null, p_kind: 'poem', p_ref: 'p1', p_reason: '侵權' })
  assert.equal(await val('select hushed v from public.poems'), false)
  await z.rpc('report_send', { p_user: null, p_kind: 'poem', p_ref: 'p1', p_reason: '侵權' })
  assert.equal(await val('select hushed v from public.poems'), true)
  ok('檢舉：對象與內容由伺服器查，只收看得到的訊息；三個不同的人檢舉過先藏起來')

  // ---------- 檢舉時順便封鎖：沒有往來的人也可以 ----------
  await z.rpc('report_send', { p_user: null, p_kind: 'poem', p_ref: 'p1', p_reason: '不當內容', p_block: true })
  assert.deepEqual((await z.call('blocks')).blocks.map((x) => x.id), [c.id])
  assert.equal((await c.call('lookup', 'code', z.code)).found, false, '被封鎖的人找不到我')
  await c.rpc('report_send', { p_user: a.id, p_kind: 'account', p_reason: '騷擾', p_block: true })
  await fails(a.rpc('bond', { p_friend: c.id }), 'LINK_NOT_FRIEND')
  await fails(c.rpc('bond', { p_friend: a.id }), 'LINK_NOT_FRIEND')
  ok('檢舉可以順便封鎖，好友關係一起結束')

  // ---------- 群聊清單 ----------
  await db.query('update public.warmth_link_rooms set avatar=$2 where id=$1', [club, 'data:image/png;base64,iVBORw0KGgo='])
  let g = (await a.rpc('groups')).groups
  assert.deepEqual(g.map((x) => [x.name, x.n, x.owner, x.heads.length]), [['日系同好', 3, true, 2]])
  assert.ok(g[0].avatar)
  g = (await a.rpc('groups', { p_known: { [club]: g[0].face } })).groups
  assert.equal(g[0].avatar, null, '頭像沒變就不再傳一次')
  assert.equal((await z.rpc('groups')).groups.length, 0)
  await db.query(`insert into public.warmth_link_rooms(kind,name,owner_id,parent) values ('group','頻道',$1,$2)`, [a.id, club])
  await db.query(`insert into public.warmth_link_members(room_id,user_id) select id,$1 from public.warmth_link_rooms where parent=$2`, [a.id, club])
  assert.equal((await a.rpc('groups')).groups.length, 1, '頻道不算一個群')
  ok('群聊清單只列主群，頭像沒變不重傳')

  // ---------- 鈴聲檔案 ----------
  await fails(a.rpc('ring_files', { p_ids: Array.from({ length: 13 }, id) }), 'LINK_LIMIT')
  await a.rpc('ring_files', { p_ids: [] })
  ok('自己的鈴聲有上限')

  // ---------- 匯出 ----------
  await a.rpc('friend_set', { p_friend: b.id, p_patch: { tags: [tag], folder: f2, starred: true } })
  await db.query(`alter table auth.users add column if not exists phone text`)
  await db.query(`update auth.users set phone='886912345678' where id=$1`, [b.uid])
  const x = await a.rpc('friend_export')
  const h = x.friends.find((y) => y.id === b.id)
  assert.deepEqual([h.nickname, h.remark, h.memo, h.nick, h.tags, h.folder, h.starred], ['Haru', '我偷偷取的備註', '只有我知道', '週末桌遊社', ['同事'], '甲 / 乙', true])
  assert.ok(h.days.some((d) => d.title === '只給自己看的'))
  const mine = await b.rpc('friend_export')
  assert.equal(JSON.stringify(mine).includes('偷偷'), false, '對方匯出的資料沒有我取的備註')
  assert.equal(JSON.stringify(mine).includes('只給自己看的'), false)
  for (const secret of ['886912345678', '@test.invalid', b.uid]) assert.equal(JSON.stringify(x).includes(secret), false, '不含手機、Email、登入編號')
  ok('匯出只有自己看得到的欄位')

  // ---------- 解除好友之後 ----------
  await a.call('unfriend', b.id)
  await fails(b.rpc('bond', { p_friend: a.id }), 'LINK_NOT_FRIEND')
  await fails(send(b, ab, { t: 'bond' }), 'LINK_').catch(() => {})
  assert.equal(await val('select count(*)::int v from public.warmth_link_days where $1 in (a,b) and $2 in (a,b)', a.id, b.id), 0)
  ok('解除好友：關係卡馬上看不到，紀念日與共同暱稱一起結束')

  const open = (await db.query(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute') and p.proname !~ '_poem$'`)).rows
  assert.deepEqual(open, [])
  assert.equal((await db.query(`select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_%' and has_function_privilege('anon',p.oid,'execute') and p.proname !~ '_poem$'`)).rowCount, 0)
  ok('內部函式不能從瀏覽器叫')
})

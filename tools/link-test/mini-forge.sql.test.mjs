// 自訂小程式、自動化、待辦加強、一起玩的邀請卡：權限、不會無限觸發、上限、內部函式叫不到。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.c = s.c
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v
    }
    p.put = async (room, app, kind, item, o = {}) => p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: o.id ?? id(), p_item: item, p_ver: o.ver ?? null })
    p.list = async (room, app, kind) => (await p.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((x) => !x.gone && x.kind === kind)
    p.say = (room, text) => p.rpc('send', { p_room: room, p_kind: 'text', p_body: text, p_meta: {}, p_client_id: id() })
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const group = (await a.call('group_create', '日系同好', [b.id])).room
  const sys = async (room) => (await run("select body from warmth_link_messages where room_id = $1 and kind = 'system' order by id", room)).map((x) => x.body)
  const runs = (room) => run("select title, data from warmth_mini_items where room_id = $1 and app = 'flow' and kind = 'run' and not gone order by made", room)

  // ---------- 重跑、內部函式 ----------
  const file = await readFile(new URL('../../supabase/migrations/20270425_warmth_link_mini_forge.sql', import.meta.url), 'utf8')
  await db.query(file); await db.query(file)
  for (const f of ["flow_tick()", "flow_fire(null,'word',null,'','')", "export_forge(null)", "todo_ring()", "forge_app(null,null)"]) await assert.rejects(a.c.query('select public.warmth_link__' + f), /permission denied/)
  await assert.rejects(a.c.query('select * from public.warmth_mini_programs'), /permission denied/)
  ok('重跑兩次沒事；內部函式與表格，瀏覽器叫不到')

  // ---------- 自訂小程式 ----------
  const html = (t) => '<!doctype html><title>' + t + '</title><p>一個可以記分的小工具</p>'
  await fails(a.put(group, 'forge', 'app', { title: '直接塞' }), 'LINK_BAD')
  const app = id(), one = (await b.rpc('forge_save', { p_room: group, p_id: app, p_item: { title: '記分板', icon: 'trophy', about: '玩桌遊時用', html: html('一'), ai: true, maker: 'x', v: 99 } })).item
  assert.equal(one.data.v, 1); assert.equal(one.data.maker, b.id); assert.equal(one.data.ai, true); assert.ok(!JSON.stringify(one).includes('doctype'), '清單裡不帶程式')
  await fails(z.rpc('forge_code', { p_id: app }), 'LINK_NOT_FOUND'); await fails(z.rpc('forge_past', { p_id: app }), 'LINK_NOT_FOUND')
  assert.match((await a.rpc('forge_code', { p_id: app })).html, /一<\/title>/)
  let cur = one
  for (let n = 2; n <= 8; n++) cur = (await b.rpc('forge_save', { p_room: group, p_id: app, p_item: { title: '記分板', html: html('第' + n) }, p_ver: cur.ver })).item
  assert.deepEqual((await a.rpc('forge_past', { p_id: app })).past.map((x) => x.v), [8, 7, 6, 5, 4, 3])
  assert.equal((await b.rpc('forge_save', { p_room: group, p_id: app, p_item: { title: '舊畫面', html: html('x') }, p_ver: 1 })).conflict, true)
  cur = (await a.rpc('forge_back', { p_id: app, p_v: 3 })).item
  assert.equal(cur.data.v, 9); assert.equal(cur.data.maker, b.id, '管理者退版，程式還是原本那個人寫的'); const now = await b.rpc('forge_code', { p_id: app }); assert.match(now.html, /第3/); assert.equal(now.author, b.id)
  cur = (await b.put(group, 'forge', 'app', { title: '分數', data: { v: 1, maker: a.id, about: '改說明' } }, { id: app, ver: cur.ver })).item
  assert.equal(cur.data.v, 9); assert.equal(cur.data.maker, b.id); assert.equal(cur.data.about, '改說明')
  await c.call('request', b.code); await b.call('respond', (await b.call('requests')).incoming[0].id, true)
  await a.call('invite', group, [c.id])
  await fails(c.rpc('forge_save', { p_room: group, p_id: app, p_item: { title: '竄改', html: html('壞') }, p_ver: cur.ver }), 'LINK_FORBIDDEN')
  await fails(c.rpc('forge_back', { p_id: app, p_v: 5 }), 'LINK_FORBIDDEN')
  await fails(a.rpc('forge_save', { p_room: group, p_id: id(), p_item: { title: '太大', html: 'x'.repeat(150001) } }), 'LINK_TOO_BIG')
  const size = async () => Number((await run('select bytes from warmth_mini_rooms where room_id = $1', group))[0].bytes), real = Number((await run('select coalesce(sum(octet_length(html)), 0) n from warmth_mini_programs where room_id = $1', group))[0].n)
  assert.equal(await size(), real)
  ok('自訂小程式：只有作者和管理者能換版本、版本可以退回、誰做的由伺服器寫、清單不帶程式、佔的空間算得準')

  await a.rpc('report_send', { p_user: b.id, p_kind: 'forge', p_ref: app, p_reason: '不當內容' })
  const rep = (await run("select target, evidence from warmth_link_reports where kind = 'forge'").catch(async () => run("select * from warmth_link_reports where kind = 'forge'")))[0]
  assert.match(JSON.stringify(rep), /第 9 版/); await fails(z.rpc('report_send', { p_user: b.id, p_kind: 'forge', p_ref: app, p_reason: '不當內容' }), 'LINK_NOT_FOUND')

  // ---------- 小程式存的資料 ----------
  await fails(b.put(group, 'forge', 'store', { data: { n: 1 } }), 'LINK_BAD')
  await fails(b.put(group, 'forge', 'store', { parent: app, slot: 'Bad Slot', data: {} }), 'LINK_BAD')
  await fails(b.put(ab, 'forge', 'store', { parent: app, slot: 'x', data: {} }), 'LINK_GONE')
  const score = (await b.put(group, 'forge', 'store', { parent: app, slot: 'team', data: { n: 1 } })).item
  assert.equal((await c.put(group, 'forge', 'store', { data: { n: 2 } }, { id: score.id, ver: 1 })).item.data.n, 2)
  const vote = (await b.put(group, 'forge', 'store', { parent: app, slot: 'my_vote', data: { pick: 'A' } })).item
  await fails(c.put(group, 'forge', 'store', { data: { pick: 'B' } }, { id: vote.id, ver: 1 }), 'LINK_FORBIDDEN')
  await fails(c.rpc('mini_drop', { p_id: vote.id }), 'LINK_FORBIDDEN')
  const draw = (await b.put(group, 'forge', 'store', { parent: app, slot: 'luck_draw', data: { names: ['a', 'b'], luck: 0 } })).item
  assert.ok(draw.data.luck > 0 && draw.data.luck < 1, '號碼由伺服器給')
  await fails(b.put(group, 'forge', 'store', { data: { names: ['a'] } }, { id: draw.id, ver: 1 }), 'LINK_FORBIDDEN')
  await fails(c.rpc('mini_drop', { p_id: draw.id }), 'LINK_FORBIDDEN')
  await fails(c.rpc('mini_drop', { p_id: app }), 'LINK_FORBIDDEN')
  await a.rpc('mini_drop', { p_id: app })
  await fails(b.rpc('forge_code', { p_id: app }), 'LINK_GONE'); assert.equal((await b.list(group, 'forge', 'store')).length, 0)
  await a.rpc('mini_drop', { p_id: app, p_back: true }); assert.equal((await b.list(group, 'forge', 'store')).length, 3)
  ok('小程式的資料：各自的只有自己能改、抽出來的結果不能改也不能偷刪、管理者可以整個移除再復原')

  // ---------- 待辦 ----------
  const soon = new Date(Date.now() + 36e5).toISOString()
  const t = (await a.put(ab, 'todo', 'task', { title: '倒垃圾', due: soon, duty: b.id, data: { repeat: 'week', remind: 30, tz: 'Asia/Taipei', by: z.id } })).item
  assert.equal(t.data.by, undefined)
  assert.equal((await run('select count(*)::int n from warmth_todo_bells where item = $1', t.id))[0].n, 1)
  const kid = (await a.put(ab, 'todo', 'task', { title: '回收分類', parent: t.id })).item
  await fails(a.put(ab, 'todo', 'task', { title: '第三層', parent: kid.id }), 'LINK_BAD')
  assert.deepEqual((await b.rpc('todo_mine')).items.map((x) => [x.title, x.name]), [['倒垃圾', '藍瀨']])
  assert.equal((await a.rpc('todo_mine')).items.length, 0)
  const done = (await b.put(ab, 'todo', 'task', { state: 'done' }, { id: t.id, ver: 1 })).item
  assert.equal(done.data.by, b.id)
  let all = await a.list(ab, 'todo', 'task'), next = all.find((x) => x.title === '倒垃圾' && x.id !== t.id)
  assert.equal(Date.parse(next.due) - Date.parse(soon), 7 * 864e5); assert.equal(next.data.repeat, 'week'); assert.equal(next.data.by, undefined)
  assert.equal(all.filter((x) => x.parent === next.id).length, 1, '子項跟著排到下一次')
  await b.put(ab, 'todo', 'task', { state: '' }, { id: t.id, ver: 2 })
  all = await a.list(ab, 'todo', 'task'); assert.equal(all.length, 2, '改回沒做好，多排的那一次會收回')
  await b.put(ab, 'todo', 'task', { state: 'done' }, { id: t.id, ver: 3 }); assert.equal((await a.list(ab, 'todo', 'task')).length, 4)
  assert.equal((await run('select count(*)::int n from warmth_todo_bells where item = $1', t.id))[0].n, 0)
  const said = await a.say(ab, '記得買展覽票'), other = await a.say((await a.call('rooms')).rooms.find((r) => r.peer?.id === c.id).id, '秘密')
  const from = (await b.put(ab, 'todo', 'task', { title: '買票', data: { msg: String(said.id), from: z.id } })).item
  assert.equal(from.data.from, a.id, '是誰說的由伺服器查')
  await fails(b.put(ab, 'todo', 'task', { title: '偷看', data: { msg: String(other.id) } }), 'LINK_GONE')
  assert.equal((await run("select warmth_link__todo_next('2027-01-31T12:00Z', 'month', 'Asia/Taipei', '2027-02-20T00:00Z') t"))[0].t.toISOString(), '2027-02-28T12:00:00.000Z')
  assert.equal((await run("select warmth_link__todo_next('2027-01-31T12:00Z', 'month', 'Asia/Taipei', '2027-03-01T00:00Z') t"))[0].t.toISOString(), '2027-03-31T12:00:00.000Z')
  assert.equal((await run("select warmth_link__todo_next('2020-01-01T12:00Z', 'day', 'Asia/Taipei', '2027-03-01T13:00Z') t"))[0].t.toISOString(), '2027-03-02T12:00:00.000Z')
  ok('待辦：重複會排下一次、按錯可以收回、子項一層、出處要是看得到的那一則、只給我自己的')

  // ---------- 自動化：權限 ----------
  const rule = (when, then, o = {}) => ({ title: o.title || '', data: { when, then } })
  await fails(b.put(group, 'flow', 'rule', rule({ t: 'join' }, { t: 'say', text: '歡迎' })), 'LINK_FORBIDDEN')
  await fails(a.put(ab, 'flow', 'rule', rule({ t: 'join' }, { t: 'say', text: '歡迎' })), 'LINK_BAD')
  await fails(a.put(ab, 'flow', 'rule', rule({ t: 'done' }, { t: 'news', text: '公告' })), 'LINK_BAD')
  await fails(a.put(group, 'flow', 'rule', rule({ t: 'word', w: '好' }, { t: 'say', text: '嗨' })), 'LINK_BAD')
  await fails(a.put(group, 'flow', 'rule', rule({ t: 'time', at: '25:00', days: [1] }, { t: 'say', text: '嗨' })), 'LINK_BAD')
  await fails(a.put(group, 'flow', 'rule', rule({ t: 'time', at: '08:00', date: '2020-01-01' }, { t: 'say', text: '嗨' })), 'LINK_BAD')
  await fails(a.put(group, 'flow', 'run', { title: '假紀錄' }), 'LINK_FORBIDDEN')

  // ---------- 自動化：會做事、不會自己觸發自己 ----------
  const word = (await a.put(group, 'flow', 'rule', rule({ t: 'word', w: '聚餐' }, { t: 'say', text: '有人說到聚餐了，{誰}' }))).item
  assert.match((await sys(group)).at(-1), /藍瀨 開啟了自動化：訊息出現「聚餐」時執行/)
  await b.say(group, '週末要不要聚餐')
  assert.equal((await sys(group)).at(-1), '有人說到聚餐了，阿落', '提醒的字裡也有「聚餐」，但不會再觸發自己')
  assert.equal((await runs(group)).length, 1); assert.ok(!JSON.stringify(await runs(group)).includes('週末'), '紀錄裡沒有訊息內容')
  assert.equal(Number((await run('select last_id from warmth_link_rooms where id = $1', group))[0].last_id), Number((await run('select max(id) id from warmth_link_messages where room_id = $1', group))[0].id), '最後一則訊息的編號沒有亂掉')
  await b.say(ab, '聚餐'); assert.equal((await runs(ab)).length, 0, '別的聊天室不會執行')

  await a.put(group, 'flow', 'rule', rule({ t: 'join' }, { t: 'say', text: '歡迎 {誰}' }))
  const d = await join('小桃'); await friend(a, d); await a.call('invite', group, [d.id])
  assert.equal((await sys(group)).filter((x) => x === '歡迎 小桃').length, 1)
  // 互相觸發的兩條：完成待辦 → 新增待辦；有新活動 → 提議活動
  await a.put(group, 'flow', 'rule', rule({ t: 'done' }, { t: 'todo', text: '接著做：{什麼}', days: 1 }))
  await a.put(group, 'flow', 'rule', rule({ t: 'event' }, { t: 'event', text: '再約一次', days: 7, at: '19:00' }))
  const td = (await b.put(group, 'todo', 'task', { title: '訂位' })).item; await b.put(group, 'todo', 'task', { state: 'done' }, { id: td.id, ver: 1 })
  assert.deepEqual((await a.list(group, 'todo', 'task')).map((x) => x.title).sort(), ['接著做：訂位', '訂位'])
  await b.put(group, 'calendar', 'event', { title: '看展', due: soon, data: { start: soon } })
  let ev = await a.list(group, 'calendar', 'event'); assert.deepEqual(ev.map((x) => [x.title, x.state || '']).sort(), [['再約一次', 'ask'], ['看展', '']].sort())
  const again = ev.find((x) => x.title === '再約一次'); await a.put(group, 'calendar', 'event', { state: '' }, { id: again.id, ver: again.ver })
  assert.equal((await a.list(group, 'calendar', 'event')).length, 2, '自動提議的活動約好之後，不會又提議一次')
  ok('自動化：訊息、加入、待辦、活動都會執行，而且不會自己觸發自己')

  // ---------- 時間、上限 ----------
  const news = (await a.put(group, 'flow', 'rule', rule({ t: 'time', at: '20:00', days: [1, 2, 3, 4, 5, 6, 7], tz: 'Asia/Taipei' }, { t: 'news', text: '今晚八點開始' }))).item
  assert.equal((await run('select warmth_link__flow_tick() n'))[0].n, 0)
  await run("update warmth_mini_flow_next set run_at = now() - interval '1 minute' where item = $1", news.id)
  await run('select warmth_link__flow_tick()')
  assert.equal((await run('select title from warmth_group_news where room_id = $1', group))[0].title, '今晚八點開始')
  assert.ok((await run('select run_at > now() ok from warmth_mini_flow_next where item = $1', news.id))[0].ok)
  const once = (await a.put(ab, 'flow', 'rule', rule({ t: 'time', at: '09:00', date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), tz: 'Asia/Taipei' }, { t: 'say', text: '出發了', loud: true }))).item
  // 時間還沒到的一次性規則：時鐘撥過去之後，下一次算不出來就關掉
  await run('set session_replication_role = replica'); await run("update warmth_mini_items set data = jsonb_set(data, '{when,date}', '\"2026-01-01\"') where id = $1", once.id); await run('set session_replication_role = default')
  await run("update warmth_mini_flow_next set run_at = now() - interval '1 minute' where item = $1", once.id); await run('select warmth_link__flow_tick()')
  assert.equal((await sys(ab)).at(-1), '出發了'); assert.equal((await a.list(ab, 'flow', 'rule'))[0].state, 'off', '只有一次的，做完就關掉')
  const words = (await runs(group)).length
  for (let i = 0; i < 30; i++) { await run('delete from warmth_link_rate'); await run("update warmth_link_messages set created_at = created_at - interval '2 minutes' where kind = 'text'"); await b.say(group, '聚餐 ' + i) }
  const after = await runs(group)
  assert.equal(after.filter((x) => x.data.ok).length, 30, '每小時最多 30 次'); assert.equal(after.filter((x) => !x.data.ok).length, 1, '暫停只記一次'); assert.ok(words < 30)
  assert.equal((await b.say(group, '還是說得了話')).body, '還是說得了話')
  for (let i = (await a.list(group, 'flow', 'rule')).length; i < 20; i++) await a.put(group, 'flow', 'rule', { title: '草稿' + i })
  await fails(a.put(group, 'flow', 'rule', { title: '第 21 條' }), 'LINK_LIMIT')
  ok('自動化：每天的會排下一次、每小時 30 次、20 條規則，超過了聊天照常')

  // ---------- 關掉、不是管理者、不是好友 ----------
  await a.put(group, 'flow', 'rule', { state: 'off' }, { id: word.id, ver: (await a.list(group, 'flow', 'rule')).find((x) => x.id === word.id).ver })
  assert.match((await sys(group)).at(-1), /關閉了自動化/)
  await a.put(ab, 'flow', 'rule', rule({ t: 'word', w: '晚安' }, { t: 'say', text: '早點睡' })); await b.say(ab, '晚安'); assert.equal((await sys(ab)).at(-1), '早點睡')
  const left = await a.put(ab, 'flow', 'rule', rule({ t: 'time', at: '09:00', days: [1] }, { t: 'say', text: '早安' }))
  await b.call('friend_remove', a.id).catch(async () => run('delete from warmth_link_friends where user_id in ($1, $2) and friend_id in ($1, $2)', a.id, b.id))
  await run("update warmth_mini_flow_next set run_at = now() - interval '1 minute' where item = $1", left.item.id); const n = (await sys(ab)).length
  await run('select warmth_link__flow_tick()'); assert.equal((await sys(ab)).length, n, '不是好友之後不會再說話')
  ok('自動化：關掉會說一聲、解除好友之後停下來')

  // ---------- 一起玩 ----------
  const inv = await a.rpc('game_new', { p_room: group, p_mode: 'guess', p_client: 'game-' + id() })
  assert.equal(inv.meta.card.t, 'game'); assert.equal(inv.body, '[一起玩] 你畫我猜')
  let look = (await b.rpc('game_look', { p_ids: [inv.id] })).games[0]
  assert.deepEqual([look.phase, look.in], ['open', [a.id]])
  assert.equal((await z.rpc('game_look', { p_ids: [inv.id] })).games.length, 0)
  await b.rpc('party_join', { p_code: inv.meta.card.code }); await c.rpc('game_later', { p_id: inv.id })
  look = (await a.rpc('game_look', { p_ids: [inv.id] })).games[0]
  assert.deepEqual([look.in, look.later], [[a.id, b.id], [c.id]])
  await fails(z.rpc('game_later', { p_id: inv.id }), 'LINK_FORBIDDEN'); await fails(a.rpc('game_later', { p_id: inv.id }), 'LINK_BAD')
  await fails(c.rpc('send', { p_room: group, p_kind: 'card', p_body: '', p_meta: { card: { t: 'game', code: inv.meta.card.code } }, p_client_id: id() }), 'LINK_GONE')
  await fails(z.rpc('game_new', { p_room: group, p_mode: 'guess', p_client: 'game-' + id() }), 'LINK_FORBIDDEN')
  ok('一起玩：發邀請、兩邊看到誰在裡面、晚點再說、不在房裡的人不能發卡')

  // ---------- 註銷與匯出 ----------
  const mine = (await run('select warmth_link__export_forge($1) j', b.id))[0].j
  assert.ok(mine.programs.length && mine.records.length && mine.todos.length); assert.ok(!JSON.stringify(await run('select warmth_link__export_forge($1) j', c.id)).includes('買票'))
  await db.query('delete from auth.users where id = $1', [b.uid])
  assert.equal((await run('select count(*)::int n from warmth_mini_programs where author is not null and author = $1', b.id))[0].n, 0)
  ok('匯出只有自己的；帳號刪掉之後不留作者')
})

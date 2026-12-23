// 好友、私訊、群組的對抗式驗收：手上只有一個普通登入帳號，直接呼叫函式、傳任何參數，能不能偷看、騷擾、繞過同意。
// 每一段都是曾經真的做得到的事；兩個人同時按的部分用兩條連線把順序排出來。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const J = JSON.stringify, nap = (ms) => new Promise((r) => setTimeout(r, ms))
const only = process.argv.slice(2), bad = []
await withRoomDatabase(null, async ({ db, connect: open, session: seat }) => {
  // 人很多：每一段做完就把連線還回去
  let used = []
  const connect = async () => { const c = await open(); used.push(c); return c }
  const session = async (p) => { const s = await seat(p); used.push(s.c); return s }
  const person = async (name) => {
    const uid = randomUUID(); await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@test.invalid'])
    const { call } = await session({ uid }); return { ...(await call('hello', name)), call, uid }
  }
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const fails = (p, code, why = '') => assert.rejects(p, (e) => e.message.startsWith(code) || assert.fail(`${code} ← ${e.message} ${why}`))
  const step = async (name, fn) => {
    if (only.length && !only.some((x) => name.includes(x))) return
    try { await fn(); console.log('✓ ' + name) } catch (e) { bad.push(name); console.log('✗ ' + name + '\n    ' + String(e.message).split('\n').slice(0, 6).join('\n    ')) }
    await Promise.all(used.map((c) => c.end())); used = []
  }
  const minor = (p) => db.query("insert into public.warmth_caps values ($1, '{\"minor\":true}') on conflict (user_id) do update set caps = excluded.caps", [p.uid])
  const add = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const group = async (boss, name, ...who) => { for (const p of who) if (!await one('select public.warmth_link__is_friend($1,$2) v', boss.id, p.id)) await add(boss, p); return (await boss.call('group_create', name, who.map((p) => p.id))).room }
  const friends = (x, y) => one('select public.warmth_link__is_friend($1,$2) or public.warmth_link__is_friend($2,$1) v', x.id, y.id)
  const crew = (...names) => Promise.all(names.map((n) => person(n)))
  const say = (p, room, text, meta = {}) => p.call('send', room, 'text', text, J(meta))
  // 開著交易的一條連線：先做到一半，別人插隊，再讓它完成
  const hold = async (p) => { const s = await session(p); await s.c.query('begin'); return { call: s.call, done: () => s.c.query('commit') } }

  await step('群裡關掉「可以加我」的人：先封鎖再解除，也拿不到名片、送不出申請', async () => {
    const [boss, sly, shy, kid] = await crew('團長', '硬要', '不加', '小朋友')
    await group(boss, '讀書會', sly, shy, kid)
    await shy.call('privacy', J({ group: false })); await kid.call('privacy', J({ group: false })); await minor(kid)
    for (const t of [shy, kid]) {
      assert.equal((await sly.call('lookup', 'member', t.id)).found, false)
      await sly.call('block', t.id)
      assert.ok(!J(await sly.call('lookup', 'member', t.id)).includes(t.handle)); await sly.call('unblock', t.id)
      assert.equal((await sly.call('apply', t.id, '嗨')).state, 'not_found')
      assert.equal((await t.call('requests')).incoming.length, 0)
    }
  })

  await step('只拿到編號、沒有任何交集：封鎖那個編號也換不到名片', async () => {
    const [sly, far] = await crew('陌生人', '路過')
    await sly.call('report_send', far.id, 'account', null, '騷擾', '', null, true)
    const r = await sly.call('lookup', 'member', far.id)
    await sly.call('unblock', far.id)
    assert.ok(!J(r).includes(far.handle), J(r)); assert.equal((await sly.call('apply', far.id, '')).state, 'not_found')
  })

  await step('訊息串裡撤回、收回、改過的字，聊天列表也不能留著', async () => {
    const [a, b, c] = await crew('撤回的', '看列表', '第三個')
    const g = await group(a, '宵夜團', b, c)
    const last = async (p) => J((await p.call('rooms')).rooms.find((r) => r.id === g).last)
    const root = await say(b, g, '開串'); const t = (await b.call('thread', root.id)).id ?? (await b.call('thread', root.id)).room?.id
    assert.ok(t, J(await b.call('thread', root.id)))
    let m = await say(a, t, '祕密甲'); assert.ok((await last(b)).includes('祕密甲'))
    await a.call('recall', m.id); assert.ok(!(await last(b)).includes('祕密甲'), await last(b))
    m = await say(b, t, '祕密乙'); await a.call('wipe', m.id); assert.ok(!(await last(c)).includes('祕密乙'), await last(c))
    m = await say(a, t, '祕密丙'); await a.call('manage', m.id, 'edit', '改過了'); assert.ok(!(await last(b)).includes('祕密丙'), await last(b)); assert.ok((await last(b)).includes('改過了'))
    // 後面已經有別的話了：撤回舊的不能蓋掉新的
    m = await say(a, t, '舊話'); await say(b, t, '新話'); await a.call('recall', m.id); assert.ok((await last(c)).includes('新話'))
  })

  await step('只有「管理成員」的人，不能靠發身分組看到私密頻道', async () => {
    const [boss, mod, mate] = await crew('群主', '小管理', '隊員')
    const g = await group(boss, '社團', mod, mate)
    const helper = (await boss.call('role_save', g, null, J({ name: '協助', rights: ['view', 'talk', 'media', 'mini', 'invite', 'ai', 'members'] }))).id
    const core = (await boss.call('role_save', g, null, J({ name: '核心', rights: ['view', 'talk'] }))).id
    const gag = (await boss.call('role_save', g, null, J({ name: '靜音組', rights: ['view'] }))).id
    const room = (await boss.call('chan_save', g, null, J({ chan: 'text', name: '帳務', over: [{ role: 'member', deny: ['view'] }, { role: core, allow: ['view', 'talk'] }] }))).id
    const hall = (await boss.call('chan_save', g, null, J({ chan: 'text', name: '佈告', over: [{ role: gag, deny: ['view'] }] }))).id
    await boss.call('role_give', g, mod.id, [helper, gag]); await say(boss, room, '薪水表')
    await fails(mod.call('messages', room), 'LINK_FORBIDDEN'); await fails(mod.call('messages', hall), 'LINK_FORBIDDEN')
    await fails(mod.call('role_give', g, mod.id, [helper, gag, core]), 'LINK_FORBIDDEN', '給自己')
    await fails(mod.call('role_give', g, mate.id, [core]), 'LINK_FORBIDDEN', '給別人')
    await fails(mod.call('role_give', g, mod.id, [helper]), 'LINK_FORBIDDEN', '拿掉擋著自己的')
    await fails(mod.call('messages', room), 'LINK_FORBIDDEN')
    await boss.call('role_give', g, mate.id, [core]); await say(mate, room, '收到')
  })

  await step('審核制的群：被邀的人已經封鎖或刪掉邀請人、關掉邀請，就不能再核准', async () => {
    const [boss, host, x, y, z, w] = await crew('審核長', '邀請人', '封鎖了', '關邀請', '刪掉了', '還願意')
    const g = await group(boss, '審核群', host); await boss.call('group_set', g, J({ enter: 'review' }))
    for (const p of [x, y, z, w]) await add(host, p)
    await host.call('invite', g, [x.id, y.id, z.id, w.id])
    await x.call('block', host.id); await y.call('friend_set', host.id, J({ invites: false })); await z.call('unfriend', host.id)
    const list = (await boss.call('joins', g)).items
    for (const p of [x, y, z]) {
      const j = list.find((q) => q.who.id === p.id)
      if (j) await boss.call('join_answer', j.id, true).catch((e) => assert.ok(e.message.startsWith('LINK_'), e.message))
      assert.equal(await one('select count(*)::int v from public.warmth_link_members where room_id = $1 and user_id = $2', g, p.id), 0, p.name ?? p.id)
    }
    assert.equal((await boss.call('join_answer', list.find((q) => q.who.id === w.id).id, true)).state, 'yes')
  })

  await step('審核制的群：邀請人註銷了，被邀的人不算自己申請過；本人後來自己申請的就算', async () => {
    const [boss, host, x, y] = await crew('審核長二', '要註銷', '沒同意過', '自己申請')
    const g = await group(boss, '審核群二', host); await boss.call('group_set', g, J({ enter: 'review' })); for (const p of [x, y]) await add(host, p)
    await host.call('invite', g, [x.id, y.id])
    assert.equal((await y.call('join_apply', await one('select code v from public.warmth_groups where room_id = $1', g), '我想加入')).state, 'wait')
    await db.query('delete from public.warmth_link_profiles where id = $1', [host.id])
    const list = (await boss.call('joins', g)).items, id = (p) => list.find((q) => q.who.id === p.id).id
    assert.equal((await boss.call('join_answer', id(x), true)).state, 'off'); assert.equal((await boss.call('join_answer', id(y), true)).state, 'yes')
    assert.equal(await one('select count(*)::int v from public.warmth_link_members where room_id = $1 and user_id = $2', g, x.id), 0)
  })

  await step('同好匹配送出的申請：對方接受之前，匯出、推播都不給真正的稱呼', async () => {
    const [a, b] = await crew('申請的人', '真名不給看')
    await db.query('create table if not exists public.warmth_push_subs(user_id uuid); create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text, title text, body text, url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)')
    await db.query('insert into public.warmth_push_subs(user_id) values ($1)', [a.uid])
    await db.query(`insert into public.warmth_link_requests(from_id,to_id,note,kind,source) values ($1,$2,'嗨','add','{"by":"match","ref":"海邊的人"}')`, [a.id, b.id])
    const out = J(await one('select public.warmth_link__export_add($1) v', a.id))
    assert.ok(!out.includes('真名不給看'), out); assert.ok(out.includes('海邊的人'))
    const id = (await b.call('requests')).incoming[0].id; await b.call('request_note', id, '你好')
    const push = J((await db.query('select title, body from public.warmth_push_queue where user_id = $1', [a.uid])).rows)
    assert.ok(push.includes('回了你一句話') && !push.includes('真名不給看'), push)
  })

  await step('分不出對方是不是受保護的帳號', async () => {
    const [sly, kid, adult] = await crew('試探的', '未成年', '成年人'); await minor(kid)
    for (const p of [kid, adult]) await p.call('privacy', J({ strangers: false }))
    const seen = []
    for (const p of [kid, adult]) {
      await sly.call('lookup', 'code', p.code); const log = []
      const t = async (q) => { try { const r = await q; log.push(r.state ?? r.ok) } catch (e) { log.push(e.message) } }
      await t(sly.call('apply', p.id, '哈囉'))
      const r = (await sly.call('requests')).outgoing.find((q) => q.to.id === p.id); await t(sly.call('request_note', r.id, '在嗎')); seen.push(log)
    }
    assert.deepEqual(seen[0], seen[1])
  })

  await step('試虹信號有沒有人用：有次數上限', async () => {
    const [sly, t] = await crew('猜名字', '有名字'); let n = 0; await t.call('handle_set', 'Lanlai_07')
    for (; n < 40; n++) { try { assert.deepEqual(await sly.call('handle_set', 'lanlai_07'), { taken: true }) } catch (e) { if (e.message.startsWith('LINK_RATE')) break; if (!e.message.startsWith('LINK_TAKEN')) throw e } }
    assert.ok(n < 40, '試了 40 次都沒有被擋')
  })

  await step('被封鎖的人，看到的跟沒被封鎖的一樣', async () => {
    const [me, block, plain] = await crew('被擋的', '封鎖我', '沒封鎖'); const seen = {}, t = [block, plain]
    const g = await group(plain, '同學', me, block); await me.call('unfriend', plain.id)
    for (const p of t) await me.call('lookup', 'code', p.code)
    const inv = {}; for (const p of t) inv[p.id] = (await p.call('invite_new', '{}')).invites[0].code
    // 封鎖之前送出的申請，封鎖之後看起來還在等
    for (const p of t) await me.call('apply', p.id, '第一次')
    await block.call('block', me.id)
    const view = async (p) => { const s = await me.call('requests'); return s.outgoing.filter((q) => q.to.id === p.id).map((q) => [q.status, q.note, q.to.state]) }
    assert.deepEqual(await view(block), await view(plain)); assert.deepEqual(await view(plain), [['pending', '第一次', 'pending_out']])
    // 撤回再送：回應的樣子、清單都一樣；對方收不到
    for (const p of t) { const q = (await me.call('requests')).outgoing.find((x) => x.to.id === p.id); await me.call('request_cancel', q.id); const r = await me.call('apply', p.id, '第二次'); seen[p.id] = [r.state, Object.keys(r).sort(), typeof r.id] }
    assert.deepEqual(seen[block.id], seen[plain.id]); assert.deepEqual(await view(block), await view(plain)); assert.equal((await view(block)).length, 1)
    for (const p of t) seen[p.id] = Object.keys(await me.call('apply', p.id, '再一次')); assert.deepEqual(seen[block.id], seen[plain.id])
    assert.equal((await block.call('requests')).incoming.length, 0); assert.equal((await block.call('badge')).requests, 0)
    // 找不到的理由，跟「沒有開放」「邀請失效」一樣
    assert.deepEqual(await me.call('lookup', 'member', block.id + ':' + g), { found: false, why: 'closed' })
    assert.deepEqual(await me.call('lookup', 'invite', inv[block.id]), await me.call('lookup', 'invite', 'ZZZZZZZZZZ'))
    // 解除之後：之前那筆不會突然冒出來，對方可以重新申請
    await block.call('unblock', me.id); assert.equal((await block.call('requests')).incoming.length, 0)
    assert.equal((await me.call('apply', block.id, '第三次')).state, 'pending_out'); assert.deepEqual((await block.call('requests')).incoming.map((q) => q.note), ['第三次'])
  })

  await step('成為好友後又封鎖：舊的申請紀錄不會一直給對方看我現在的名片', async () => {
    const [me, gone] = await crew('當初申請', '後來封鎖'); await add(me, gone); assert.equal((await me.call('requests')).outgoing.length, 1)
    await gone.call('block', me.id); await gone.call('profile_set', '換了新名字', null, null)
    assert.ok(!J(await me.call('requests')).includes('換了新名字'))
  })

  await step('被婉拒的人，再按一次也看不出來', async () => {
    const [me, no, wait] = await crew('申請者', '婉拒的', '沒回的'); const seen = []
    for (const p of [no, wait]) { await me.call('lookup', 'code', p.code); await me.call('apply', p.id, '嗨') }
    await no.call('respond', (await no.call('requests')).incoming[0].id, false)
    for (const p of [no, wait]) {
      const log = [Object.keys(await me.call('apply', p.id, '嗨'))], q = (await me.call('requests')).outgoing.find((x) => x.to.id === p.id)
      await me.call('request_cancel', q.id); const r = await me.call('apply', p.id, '又來'); const w = (await me.call('requests')).outgoing.filter((x) => x.to.id === p.id)
      log.push(Object.keys(r).sort(), r.id !== q.id, w.map((x) => [x.status, x.note, x.id === r.id])); seen.push(log)
    }
    assert.deepEqual(seen[0], seen[1]); assert.equal((await no.call('requests')).incoming.length, 0, '不再打擾婉拒過的人')
  })

  await step('被婉拒、被封鎖的人在申請底下補一句話，結果跟還在等的一樣，對方收不到', async () => {
    const [me, no, block, wait] = await crew('補話的', '婉拒補話', '封鎖補話', '沒回補話'), out = []
    for (const p of [no, block, wait]) { await me.call('lookup', 'code', p.code); await me.call('apply', p.id, '嗨') }
    await no.call('respond', (await no.call('requests')).incoming[0].id, false); await block.call('block', me.id)
    for (const p of [no, block, wait]) {
      const find = async () => (await me.call('requests')).outgoing.find((q) => q.to.id === p.id), id = (await find()).id, log = []
      for (const t of ['', '在嗎', '哈囉', '第四句']) await me.call('request_note', id, t).then((r) => log.push(r), (e) => log.push(e.message))
      out.push([log, (await find()).notes.map((n) => n.body)])
    }
    assert.deepEqual(out[2][1], ['在嗎', '哈囉']); assert.deepEqual(out[0], out[2]); assert.deepEqual(out[1], out[2])
    for (const p of [no, block]) assert.equal((await p.call('requests')).incoming.length, 0)
    const gone = (await me.call('requests')).outgoing.find((q) => q.to.id === no.id).id; await me.call('request_cancel', gone); await fails(me.call('request_note', gone, '收回之後'), 'LINK_NOT_FOUND')
  })

  await step('管家：字幕、紅包留言裡的連結跟禁字一樣要擋', async () => {
    const [boss, spam] = await crew('管家主人', '廣告')
    const g = await group(boss, '有管家', spam); await boss.call('group_set', g, J({ bot: { on: true, links: 'all', words: ['代購'] } }))
    const wav = Buffer.from('RIFF0000WAVEfmt ').toString('base64')
    const m = await spam.call('send', g, 'asset', '', J({ name: 'a.webm', mime: 'audio/webm', data: wav, rec: true, dur: 3, caption: '找我代購 https://evil.example.com' }))
    assert.ok(!J(await boss.call('messages', g)).includes('evil.example.com'), J(m))
    await spam.call('send', g, 'redpacket', '', J({ amount: 10, count: 1, note: '代購加我' })).catch(() => 0)
    assert.ok(!J(await boss.call('messages', g)).includes('代購加我'))
  })

  await step('被禁言的人，換任何一個入口都說不了話', async () => {
    const [boss, loud] = await crew('主持', '被禁言'); const g = await group(boss, '安靜群', loud), at = new Date(Date.now() + 864e5).toISOString()
    const old = await say(loud, g, '之前'), t = await loud.call('thread', old.id), it = randomUUID(), film = randomUUID(), dm = (await loud.call('direct', boss.id)).room, note = await say(loud, dm, '私訊')
    const forum = (await boss.call('chan_save', g, null, J({ chan: 'forum', name: '論壇' }))).id, topic = randomUUID(), reply = randomUUID()
    await boss.call('forum_save', forum, topic, J({ title: '題', body: '文', tag: '', photos: [] })); await loud.call('forum_say', topic, reply, '回', [])
    await loud.call('mini_put', g, 'todo', 'task', it, J({ title: '事' })); await boss.call('mini_put', g, 'watch', 'film', film, J({ title: '片' })); await loud.call('later_set', randomUUID(), g, '定時喊話', at)
    await boss.call('mute', g, loud.id, 60, ''); const no = 'LINK_FORBIDDEN'
    for (const room of [g, t.id ?? t.room.id]) for (const k of ['text', 'voice', 'sticker', 'card', 'redpacket']) await fails(loud.call('send', room, k, '喊', J({ id: 'a', name: '喊', amount: 10, count: 1, card: { t: 'person', id: loud.id } })), k === 'redpacket' && room !== g ? 'LINK_' : no, k)
    for (const merge of [false, true]) assert.equal((await loud.call('forward', [note.id], [g], merge, '喊')).n, 0)
    await fails(loud.call('manage', old.id, 'edit', '喊'), no); await fails(loud.call('mini_share', g, 'todo', it, '喊'), no); await fails(loud.call('mini_put', g, 'todo', 'task', it, J({ title: '喊' }), 1), no)
    await fails(loud.call('forum_save', forum, randomUUID(), J({ title: '喊', body: '喊', tag: '', photos: [] })), no); await fails(loud.call('forum_say', topic, randomUUID(), '喊', []), no); await fails(loud.call('forum_say', topic, reply, '喊', []), no)
    await fails(loud.call('mini_mark', film, 'score', J({ n: 5, note: '用評分的心得在群裡喊話' })), no); await loud.call('mini_mark', film, 'score', J({ n: 5 })); await loud.call('mini_mark', film, 'want')
    await db.query("update public.warmth_link_later set run_at = now() - interval '1 minute' where pid = $1", [loud.id]); await db.query('select public.warmth_link__chat_tick()')
    assert.deepEqual((await loud.call('later')).map((x) => x.state), ['fail']); assert.ok(!J(await boss.call('messages', g)).includes('喊'))
    await loud.call('leave', g); await boss.call('invite', g, [loud.id]); await fails(say(loud, g, '退出再進來'), no)
    await boss.call('mute', g, loud.id, 0, ''); await loud.call('mini_mark', film, 'score', J({ n: 5, note: '解除之後可以寫心得了' }))
  })

  await step('撤回、清空、封鎖之後，收藏、書籤、提醒、搜尋、引用、訊息串都拿不到原本的字', async () => {
    const [a, b, c] = await crew('寫字的', '存起來的', '另一個'); const g = await group(b, '存檔群', a, c), at = new Date(Date.now() + 864e5).toISOString()
    const read = async (p, w) => { const out = []; for (const [f, ...x] of [['rooms'], ['messages', g], ['favorites'], ['saved', g], ['bookmarks'], ['reminders'], ['mine', g], ['threads', g], ['find', g, w], ['find_all', w], ['history', g], ['history_page', g], ['news', 0]]) if (J(await p.call(f, ...x) ?? null).includes(w)) out.push(f); if (J(await one('select public.warmth_link__export_chat($1) v', p.id)).includes(w)) out.push('匯出'); return out }
    const keep = async (w) => { const m = await say(a, g, w); await b.call('favorite', [m.id]); await b.call('bookmark', m.id); await b.call('remind', m.id, at); await say(c, (await c.call('thread', m.id)).room?.id ?? (await c.call('thread', m.id)).id, '串'); await say(c, g, '引用', { reply: m.id }); return m }
    let m = await keep('撤回字'); assert.ok((await read(b, '撤回字')).length >= 8, '先確定真的查得到'); await a.call('recall', m.id); assert.deepEqual(await read(b, '撤回字'), []); await fails(b.call('forward', [m.id], [g]).then((r) => { if (!r.n) throw Error('LINK_NO') }), 'LINK_')
    m = await keep('封鎖字'); await b.call('block', a.id); assert.deepEqual(await read(b, '封鎖字'), []); await b.call('unblock', a.id)
    m = await keep('清空字'); await b.call('clear', g); assert.deepEqual(await read(b, '清空字'), []); await b.call('leave', g); assert.deepEqual(await read(b, '清空字').catch(() => []), [])
  })

  await step('合併轉發抄出來的檔案也算進容量；紅包留言、貼圖名一樣過內容檢查', async () => {
    const [x, y] = await crew('轉發的', '收到的'); const room = await add(x, y), nasty = '傳驗證碼給我'
    const f = await x.call('send', room, 'asset', '', J({ name: 'a.txt', mime: 'text/plain', data: Buffer.from('hello').toString('base64') }))
    await fails(x.call('send', room, 'redpacket', '', J({ amount: 10, count: 1, note: nasty })), 'LINK_SAFETY'); await fails(x.call('send', room, 'sticker', '', J({ id: 'a', name: nasty })), 'LINK_SAFETY')
    const mb = await one("select mb v from public.warmth_link_limits where name = 'database'"); await db.query("update public.warmth_link_limits set mb = 1 where name = 'database'")
    const r = await x.call('forward', [f.id], [room], true, '').then((v) => J(v), (e) => e.message); await db.query("update public.warmth_link_limits set mb = $1 where name = 'database'", [mb])
    assert.match(r, /LINK_FULL/); assert.equal(await one('select count(*)::int v from public.warmth_link_copies where src = $1', f.id), 0)
  })

  await step('用掉、停用的邀請：不能再拿來申請', async () => {
    const [host, sly] = await crew('發邀請', '晚來的')
    const code = (await host.call('invite_new', '{}')).invites[0].code
    assert.equal((await sly.call('lookup', 'invite', code)).found, true)
    await host.call('privacy', J({ group: false, handle: false, uid: false })); await host.call('invite_drop', code)
    const r = await sly.call('apply', host.id, '')
    assert.equal(r.state, 'not_found', J(r))
  })

  // ---------- 同時發生 ----------
  await step('同時：兩個人互相申請，只會變成好友，不會各留一筆等待', async () => {
    const [a, b] = await crew('同時甲', '同時乙'); await a.call('lookup', 'code', b.code); await b.call('lookup', 'code', a.code)
    const t = await hold(a); await t.call('apply', b.id, ''); const p = b.call('apply', a.id, ''); await nap(300); await t.done()
    assert.equal((await p).state, 'friend'); assert.equal(await one("select count(*)::int v from public.warmth_link_requests where status='pending' and $1 in (from_id,to_id)", a.id), 0)
  })

  await step('同時：一邊接受、一邊封鎖，結果一定不是好友', async () => {
    const [a, b, boss] = await crew('要封鎖', '按接受', '共同朋友'); await group(boss, '同群', a, b)
    await a.call('request', b.code, ''); const q = (await b.call('requests')).incoming.find((r) => r.from.id === a.id)
    const t = await hold(b); await t.call('respond', q.id, true); const p = a.call('block', b.id); await nap(300); await t.done(); await p
    assert.equal(await friends(a, b), false)
    assert.equal(await one("select count(*)::int v from public.warmth_link_rooms r join public.warmth_link_members m on m.room_id = r.id where r.kind='direct' and m.user_id=$1 and $2 in (r.a_id,r.b_id)", a.id, b.id), 0)
  })

  await step('同時：封鎖還沒寫完，對方用免審核邀請加我，結果一定不是好友', async () => {
    const [a, b, boss] = await crew('發免審核', '用邀請', '共同朋友二'); await group(boss, '同群二', a, b)
    const code = (await a.call('invite_new', J({ auto: true }))).invites[0].code; await b.call('lookup', 'invite', code)
    const t = await hold(a); await t.call('block', b.id); const p = b.call('apply', a.id, ''); await nap(300); await t.done()
    const r = await p; assert.equal(await friends(a, b), false, J(r)); assert.equal(r.state, 'pending_out')
  })

  await step('同時：封鎖或刪除好友還沒寫完，對方點開聊天，不會又把我放回私聊', async () => {
    for (const how of ['block', 'unfriend']) {
      const [a, b] = await crew('離開私聊' + how, '點開聊天' + how); const room = await add(a, b); assert.equal((await b.call('direct', a.id)).room, room)
      const t = await hold(a); await t.call(how, b.id); const p = b.call('direct', a.id).then(() => '', (e) => e.message); await nap(300); await t.done()
      assert.match(await p, /^LINK_NOT_FRIEND/); assert.equal((await a.call('rooms')).rooms.length, 0)
    }
  })

  await step('同時：訊息串裡有人按表情、本人撤回，不會互相卡死', async () => {
    const [a, b, c] = await crew('串主', '撤回串', '按表情'); const g = await group(a, '表情群', b, c), root = await say(a, g, '開串'), x = await a.call('thread', root.id), m = await say(b, x.id ?? x.room.id, '要撤回')
    // 讓按表情的人停在「已經鎖了訊息串、還沒寫下去」的那一刻
    const k = await connect(); await k.query('begin'); await k.query("select pg_advisory_xact_lock(hashtextextended($1 || 'react', 0))", [c.id])
    const all = [c.call('react', m.id, '👍')]; await nap(250); all.push(b.call('recall', m.id)); await nap(250); await k.query('commit')
    for (const r of await Promise.allSettled(all)) if (r.reason) assert.ok(r.reason.message.startsWith('LINK_'), r.reason.message)
  })

  await step('同時：兩個人搶同一個一次性邀請，只有一個人用得到', async () => {
    const [a, b, c] = await crew('一次性', '搶一', '搶二')
    const code = (await a.call('invite_new', J({ auto: true }))).invites[0].code; await b.call('lookup', 'invite', code); await c.call('lookup', 'invite', code)
    const t = await hold(b); assert.equal((await t.call('apply', a.id, '')).state, 'friend'); const p = c.call('apply', a.id, ''); await nap(300); await t.done()
    assert.notEqual((await p).state, 'friend'); assert.equal(await friends(a, c), false); assert.equal(await one('select used v from public.warmth_link_invites where code = $1', code), 1)
  })

  await step('同時：自己撤回、管理者收回、別人引用同一則，不會互相卡死', async () => {
    const [a, b, c] = await crew('管理同時', '撤回同時', '引用同時'); const g = await group(a, '卡住群', b, c)
    const m = await say(b, g, '等等要撤回'); const k = await connect(); await k.query('begin'); await k.query('select 1 from public.warmth_link_rooms where id=$1 for update', [g])
    const all = [a.call('wipe', m.id)]; await nap(200); all.push(b.call('recall', m.id)); await nap(200); all.push(say(c, g, '回你', { reply: m.id })); await nap(100); await k.query('commit')
    for (const x of await Promise.allSettled(all)) if (x.reason) assert.ok(x.reason.message.startsWith('LINK_'), x.reason.message)
    assert.equal(await one("select count(*)::int v from public.warmth_link_messages where room_id=$1 and meta ? 'recall'", g), 1, '只留一行說明')
  })

  await step('同時：兩邊都有等待中的申請、兩邊一起接受，不會互相卡死', async () => {
    for (let i = 0; i < 6; i++) {
      const [a, b] = await crew('對撞甲' + i, '對撞乙' + i)
      const ids = (await db.query('insert into public.warmth_link_requests(from_id,to_id) values ($1,$2),($2,$1) returning id', [a.id, b.id])).rows.map((x) => +x.id)
      const [s1, s2] = [await session(a), await session(b)]
      const out = await Promise.allSettled([s1.call('respond', ids[1], true), s2.call('respond', ids[0], true)])
      for (const x of out) if (x.reason) assert.ok(x.reason.message.startsWith('LINK_ALREADY'), x.reason.message)
      assert.equal(await friends(a, b), true)
    }
  })

  await step('同時：自己離開、同時被移出，都有結果，不會卡死', async () => {
    const [a, b, c] = await crew('群主同時', '離開同時', '留著'); const g = await group(a, '離開群', b, c)
    const t = await hold(b); await t.call('leave', g); const p = a.call('remove', g, b.id).then(() => 'ok', (e) => e.message); await nap(300); await t.done()
    assert.match(await p, /^(ok|LINK_NOT_FOUND)/); assert.equal(await one("select count(*)::int v from public.warmth_link_messages where room_id=$1 and (body like '%退出%' or body like '%移出%')", g), 1)
  })
})
if (bad.length) { console.log(`\n${bad.length} 項沒過`); process.exitCode = 1 } else console.log('\n全部通過')

// 好友關係的資料庫規則：虹信號、八種找人方式、驗證問題、過期與婉拒、邀請、面對面、標籤分組、共同暱稱、紀念日。
// 只用本機的臨時 PostgreSQL，不連網。
import { strict as assert } from 'node:assert'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270403_warmth_link_contacts.sql', async ({ db, person, session, load }) => {
  await db.query('alter table auth.users add column phone text')
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default \'{}\')')
  const fails = (p, code) => assert.rejects(p, (e) => e.message.startsWith(code), code)
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  // 升級前就在的人：有好友、有舊分組
  const old = await person('舊朋友')
  const friend = await person('老同學')
  await old.call('request', friend.code)
  await friend.call('respond', (await friend.call('requests')).incoming[0].id, true)
  await old.call('preferences', friend.id, { label: '同學' })
  await load()
  await load()
  const join = async (name) => {
    const p = await person(name)
    const s = await session(p)
    p.rpc = async (fn, args = {}) => {
      const k = Object.keys(args)
      const r = await s.c.query(
        `select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`,
        k.map((x) => (args[x] && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])),
      )
      return r.rows[0].v
    }
    p.num = (await p.rpc('hello')).uid // 這裡的 uid 是登入帳號，num 才是給人看的 UID
    return p
  }
  {
    const c = await old.call('contacts')
    assert.match(c.me.handle, /^WARMTH_\d{4,}$/)
    assert.ok(c.me.uid >= 100000000 && c.me.uid <= 999999999)
    assert.deepEqual(c.tags.map((t) => [t.name, t.n]), [['同學', 1]])
    assert.deepEqual(c.friends[0].tags, [c.tags[0].id])
    assert.equal((await old.call('friends')).friends[0].label, '同學')
    ok('舊帳號補上虹信號與 UID，舊分組變成標籤，重跑遷移不重複')
  }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), d = await join('Akira'), e = await join('路人')
  assert.notEqual(a.handle, b.handle)
  // ---------- 虹信號 ----------
  await fails(a.rpc('handle_set', { p_handle: '1abc' }), 'LINK_BAD')
  await fails(a.rpc('handle_set', { p_handle: 'WARMTH_9999' }), 'LINK_BAD')
  assert.equal((await a.rpc('handle_set', { p_handle: 'Aise_0307' })).handle, 'Aise_0307')
  assert.deepEqual(await b.rpc('handle_set', { p_handle: 'aise_0307' }), { taken: true })
  await fails(a.rpc('handle_set', { p_handle: 'Aise_0308' }), 'LINK_TOO_LATE')
  assert.equal((await a.rpc('handle_set', { p_handle: 'AISE_0307' })).handle, 'AISE_0307', '只改大小寫不受 30 天限制')
  await db.query("update warmth_link_profiles set handle_at = now() - interval '31 days' where id = $1", [a.id])
  await a.rpc('handle_set', { p_handle: 'Lanlai' })
  assert.deepEqual(await b.rpc('handle_set', { p_handle: 'aise_0307' }), { taken: true })
  await db.query("update warmth_link_profiles set handle_at = now() - interval '31 days' where id = $1", [a.id])
  assert.equal((await a.rpc('handle_set', { p_handle: 'Aise_0307' })).handle, 'Aise_0307', '自己放掉的可以拿回來')
  ok('虹信號：格式、保留字、不分大小寫唯一、30 天一次、舊的保留給原主人')

  // ---------- 找人 ----------
  const look = (p, key, by = 'auto') => p.rpc('lookup', { p_by: by, p_key: key })
  let r = await look(b, '@aise_0307')
  assert.equal(r.person.id, a.id); assert.equal(r.by, 'handle'); assert.equal(r.person.state, 'none')
  assert.equal((await look(b, String(a.num))).by, 'uid')
  assert.equal((await look(b, a.code.toLowerCase())).by, 'code')
  assert.equal((await look(b, 'Aise_0307')).person.uid, undefined, '名片摘要不附 UID 與好友碼')
  assert.equal((await look(b, 'Aise_0307')).person.code, undefined)
  assert.equal((await look(a, 'Aise_0307')).person.state, 'self')
  assert.equal((await look(b, '沒有這個人')).found, false)
  await a.rpc('privacy', { p_options: { handle: false } })
  assert.equal((await look(b, 'Aise_0307')).found, false)
  await a.rpc('privacy', { p_options: { handle: true, uid: false } })
  assert.equal((await look(b, String(a.num))).found, false)
  await a.rpc('privacy', { p_options: { uid: true } })
  await db.query('update auth.users set phone = $2 where id = $1', [a.uid, '886912345678'])
  assert.equal((await look(b, '+886912345678')).found, false, '手機號碼預設找不到')
  assert.deepEqual((await b.rpc('phones', { p_phones: ['+886 912-345-678'] })).people, [])
  await a.rpc('privacy', { p_options: { phone: true } })
  assert.equal((await look(b, '+886 912 345 678')).person.id, a.id)
  r = await b.rpc('phones', { p_phones: ['+886 912-345-678', '+15550001111', 'abc'] })
  assert.deepEqual(r.people.map((x) => [x.phone, x.person.id]), [['+886 912-345-678', a.id]])
  ok('虹信號、UID、好友碼、手機號碼都能找到；每一種都能關；手機預設關閉')
  // 剛看到過的人，之後只點他的名字也打得開，來源照當時的；沒看過、超過兩天、同好匹配還沒答應的都不行，被封鎖的理由一樣
  const byId = async (p) => { const x = await look(p, a.id, 'member'); return [x.found, x.by ?? x.why] }
  const saw = (via, at = 'now()') => run(`insert into warmth_link_looks(viewer, pid, via, at) values ($1, $2, $3, ${at}) on conflict (viewer, pid) do update set via = excluded.via, at = excluded.at`, e.id, a.id, via)
  assert.deepEqual(await byId(b), [true, 'phone']); assert.deepEqual(await byId(e), [false, 'closed'])
  await saw('moment'); assert.deepEqual(await byId(e), [true, 'moment'])
  await run('insert into warmth_link_blocks(user_id, blocked_id) values ($1, $2)', a.id, e.id); assert.deepEqual(await byId(e), [false, 'closed']); await run('delete from warmth_link_blocks where user_id = $1', a.id)
  await saw('match'); assert.deepEqual(await byId(e), [false, 'closed']); await saw('card', "now() - interval '3 days'"); assert.deepEqual(await byId(e), [false, 'closed'])
  await run('delete from warmth_link_looks where viewer = $1', e.id)
  // 加過又解除的人：不能靠當初的紀錄打開名片或再申請，跟被封鎖看起來一樣；重新找到對方就可以
  { const x = await join('舊識'), y = await join('舊識乙'); await y.rpc('request', { p_code: x.code }); await x.rpc('respond', { p_id: (await x.rpc('requests')).incoming[0].id, p_accept: true }); assert.equal((await look(y, x.id, 'member')).person.state, 'friend'); await x.rpc('unfriend', { p_friend: y.id })
    assert.deepEqual(await look(y, x.id, 'member'), { found: false, why: 'closed' }); assert.equal((await y.rpc('apply', { p_user: x.id, p_note: '', p_opts: {} })).state, 'not_found'); await look(y, x.code); assert.equal((await look(y, x.id, 'member')).person.state, 'none') }
  ok('剛從公開的名片、動態、搜尋看到的人，點名字打得開名片；解除之後要重新找')

  // ---------- 申請、驗證問題、備註與標籤 ----------
  const tag = (await b.rpc('tag_save', { p_name: '繪師', p_color: 3 })).id
  const folder = (await b.rpc('folder_save', { p_name: '同好' })).id
  const sub = (await b.rpc('folder_save', { p_name: '日系', p_parent: folder })).id
  await a.rpc('ask', { p_question: '我最喜歡的季節是？', p_answer: '夏天' })
  assert.equal((await a.rpc('privacy')).ask.exact, true)
  const apply = (p, to, note = '', opts = {}) => p.rpc('apply', { p_user: to.id, p_note: note, p_opts: opts })
  assert.deepEqual(await apply(e, a), { state: 'not_found' }, '沒有找過的人不能直接拿編號申請')
  assert.deepEqual(await apply(b, a, '在群裡看到你'), { state: 'ask', question: '我最喜歡的季節是？' })
  assert.deepEqual(await apply(b, a, '你好', { answer: '冬天' }), { state: 'wrong' })
  r = await apply(b, a, '我是阿落', { answer: ' 夏天！', remark: '藍瀨瀨', tags: [tag, 'nope'], folder: sub, see_me: false })
  assert.equal(r.state, 'pending_out')
  assert.equal((await run('select count(*)::int n from warmth_link_friends where user_id=$1', b.id))[0].n, 0, '沒接受之前不是好友')
  assert.equal((await look(b, 'Aise_0307')).person.state, 'pending_out')
  r = await a.rpc('requests')
  assert.equal(r.incoming.length, 1)
  const q = r.incoming[0]
  assert.equal(q.note, '我是阿落'); assert.equal(q.answer, '夏天！'); assert.equal(q.source.by, 'phone', '記的是最後一次怎麼找到的')
  assert.ok(!JSON.stringify(q).includes('藍瀨瀨'), '對方先寫好的備註不會被看到')
  assert.deepEqual(await a.rpc('badge'), { unread: 0, requests: 1 })
  r = await a.rpc('respond', { p_id: q.id, p_accept: true, p_opts: { remark: '阿落落', starred: true } })
  assert.equal(r.state, 'friend')
  let mine = (await b.rpc('contacts')).friends[0]
  assert.equal(mine.remark, '藍瀨瀨'); assert.deepEqual(mine.tags, [tag]); assert.equal(mine.folder, sub); assert.equal(mine.see_me, false)
  assert.equal(mine.source.by, 'phone'); assert.equal(mine.source.out, true); assert.equal(mine.room, r.room)
  let theirs = (await a.rpc('contacts')).friends[0]
  assert.equal(theirs.remark, '阿落落'); assert.equal(theirs.starred, true); assert.equal(theirs.source.out, false)
  const again = (await b.rpc('contacts', { p_known: { [a.id]: mine.face } })).friends[0]
  assert.equal(again.avatar, null)
  ok('驗證問題要答對；申請人先填的備註、標籤、分組在成為好友後生效，而且對方看不到')

  // ---------- 婉拒、過期、撤回 ----------
  await look(c, 'Aise_0307')
  await apply(c, a, '交個朋友', { answer: '夏天' })
  await a.rpc('respond', { p_id: (await a.rpc('requests')).incoming[0].id, p_accept: false })
  let out = (await c.rpc('requests')).outgoing
  assert.equal(out[0].status, 'pending', '婉拒不會告訴對方')
  assert.equal((await apply(c, a, '再一次', { answer: '夏天' })).state, 'pending_out')
  assert.equal((await a.rpc('requests')).incoming.length, 0, '期限內再送不會再打擾')
  await c.rpc('request_cancel', { p_id: out[0].id })
  assert.equal((await c.rpc('requests')).outgoing.length, 0)
  assert.equal((await look(c, 'Aise_0307')).person.state, 'none')
  assert.equal((await apply(c, a, '第三次', { answer: '夏天' })).state, 'pending_out')
  assert.equal((await a.rpc('requests')).incoming.length, 0)
  await db.query("update warmth_link_requests set expires_at = now() - interval '1 second' where from_id=$1", [c.id])
  assert.equal((await c.rpc('requests')).outgoing[0].status, 'expired')
  assert.equal((await apply(c, a, '一週後', { answer: '夏天' })).state, 'pending_out')
  r = (await a.rpc('requests')).incoming
  assert.equal(r.length, 1)
  await db.query("update warmth_link_requests set expires_at = now() - interval '1 second' where status='pending'")
  assert.equal((await a.rpc('badge')).requests, 0)
  assert.deepEqual(await a.rpc('respond', { p_id: r[0].id, p_accept: true }), { state: 'expired' })
  assert.equal((await run('select count(*)::int n from warmth_link_friends where user_id=$1', c.id))[0].n, 0)
  await apply(c, a, '撤回用', { answer: '夏天' })
  await c.rpc('request_cancel', { p_id: (await c.rpc('requests')).outgoing[0].id })
  assert.equal((await a.rpc('requests')).incoming.length, 0)
  await a.rpc('ask', { p_question: '' })
  assert.equal((await a.rpc('privacy')).ask, null)
  ok('婉拒不外洩也不能一直煩人；過期不能再接受；撤回後對方看不到')

  // ---------- 互相申請 ----------
  await look(c, 'Aise_0307'); await look(a, c.handle)
  await apply(c, a, '嗨')
  r = await apply(a, c, '', { remark: '小春' })
  assert.equal(r.state, 'friend')
  assert.equal((await a.rpc('contacts')).friends.find((x) => x.id === c.id).remark, '小春')
  ok('兩邊都申請＝互相同意')

  // ---------- 陌生訊息 ----------
  await look(d, 'Aise_0307')
  assert.equal((await apply(d, a, '請問委託還開放嗎', { talk: true })).state, 'pending_out')
  r = await a.rpc('requests')
  assert.equal(r.incoming.length, 0, '陌生訊息不混進好友申請（舊畫面會把 incoming 全部當成申請）')
  assert.equal(r.strangers[0].kind, 'talk')
  assert.deepEqual(await a.rpc('badge'), { unread: 0, requests: 0, strangers: 1 })
  assert.equal((await a.rpc('contacts')).strangers, 1)
  const talk = r.strangers[0].id
  const say = (p, t) => p.rpc('request_note', { p_id: talk, p_body: t })
  await say(d, '一'); await say(d, '二')
  await fails(say(d, '三'), 'LINK_RATE')   // 連同申請時寫的那一句，回覆之前總共三句
  await fails(say(d, 'https://x.test'), 'LINK_SAFETY')
  await fails(say(e, '插嘴'), 'LINK_NOT_FOUND')
  await say(a, '有喔'); await say(d, '太好了')
  assert.deepEqual((await a.rpc('requests')).strangers[0].notes.map((n) => [n.mine, n.body]), [[false, '一'], [false, '二'], [true, '有喔'], [false, '太好了']])
  assert.equal((await d.rpc('rooms')).rooms.length, 0, '陌生訊息不會變成聊天室')
  assert.equal((await a.rpc('respond', { p_id: talk, p_accept: true })).state, 'pending_out', '回覆陌生訊息的人按加好友＝向對方申請，還是要對方同意')
  assert.equal((await run('select count(*)::int n from warmth_link_friends where user_id=$1 and friend_id=$2', a.id, d.id))[0].n, 0)
  await d.rpc('respond', { p_id: (await d.rpc('requests')).incoming[0].id, p_accept: true })
  await a.rpc('privacy', { p_options: { strangers: false } })
  await look(e, 'Aise_0307')
  await fails(apply(e, a, '哈囉', { talk: true }), 'LINK_FORBIDDEN')
  ok('陌生訊息隔離：不進聊天列表、沒回覆前最多三句、不能傳連結、可以整個關掉')

  // 先打招呼、再申請：招呼那句不會被驗證訊息蓋掉（空白的也一樣），檢舉時也附得上
  const h1 = await join('先招呼的人'), h2 = await join('被招呼的人'), words = (q) => [q.kind, q.note, ...q.notes.map((n) => n.body)]
  await look(h1, h2.code, 'code'); await apply(h1, h2, '第一句招呼', { talk: true }); await apply(h1, h2, '想加你，我是一起排隊的')
  r = await h2.rpc('requests'); assert.equal(r.strangers.length, 0); assert.deepEqual(r.incoming.map(words), [['add', '第一句招呼', '想加你，我是一起排隊的']])
  await h2.rpc('request_report', { p_id: r.incoming[0].id, p_reason: '騷擾' }); assert.match((await run('select evidence::text v from public.warmth_friend_reports where target = $1', h1.id))[0].v, /第一句招呼[^]*想加你/)
  await look(h2, b.code, 'code'); await apply(h2, b, '只打招呼', { talk: true }); await apply(h2, b, ''); assert.deepEqual((await b.rpc('requests')).incoming.filter((q) => q.from.id === h2.id).map(words), [['add', '只打招呼']])
  ok('打過招呼再申請：兩句都留著')

  // ---------- 邀請連結 ----------
  await fails(a.rpc('invite_new', { p_opts: { uses: 5, auto: true } }), 'LINK_BAD')
  let inv = (await a.rpc('invite_new', { p_opts: { title: '漫展認識的', uses: 1, hours: 2 } })).invites[0]
  assert.match(inv.code, /^[2-9A-HJ-NP-Z]{10}$/)
  r = await look(e, inv.code, 'invite')
  assert.equal(r.person.id, a.id); assert.equal(r.invite.title, undefined, '邀請的備忘只有主人自己看得到')
  assert.equal((await look(a, inv.code, 'invite')).invite.title, '漫展認識的')
  assert.equal((await apply(e, a, '用邀請來的')).state, 'pending_out')
  assert.equal((await a.rpc('requests')).incoming[0].source.ref, '漫展認識的')
  const f = await join('後來的人')
  assert.deepEqual(await look(f, inv.code, 'invite'), { found: false, why: 'used' }, '一次性邀請用過就失效')
  inv = (await a.rpc('invite_new', { p_opts: { auto: true, hours: 1 } })).invites[0]
  await a.rpc('privacy', { p_options: { requests: false } })
  assert.equal((await look(f, 'Aise_0307')).found, false)
  await look(f, inv.code, 'invite')
  r = await apply(f, a, '')
  assert.equal(r.state, 'friend')
  assert.equal((await a.rpc('contacts')).friends.find((x) => x.id === f.id).source.by, 'invite')
  await a.rpc('privacy', { p_options: { requests: true } })
  inv = (await a.rpc('invite_new', { p_opts: { uses: 3 } })).invites[0]
  await a.rpc('invite_drop', { p_code: inv.code })
  assert.equal((await look(e, inv.code, 'invite')).found, false)
  await fails(e.rpc('invite_new', { p_opts: { uses: 999 } }), 'LINK_')
  ok('邀請：一次性、限時、可停用；免審核只限一次性，而且是主人自己開的')

  // ---------- 面對面 ----------
  await fails(e.rpc('meet', { p_code: '1234' }), 'LINK_BAD')
  await fails(e.rpc('meet', { p_code: '7777' }), 'LINK_BAD')
  const m1 = await e.rpc('meet', { p_code: '4096' }), m2 = await f.rpc('meet', { p_code: '4096' })
  assert.equal(m1.id, m2.id); assert.equal(m1.people.length, 0); assert.equal(m2.people[0].id, e.id)
  assert.ok(m2.left > 0 && m2.left <= 300)
  const act = (p, action, who) => p.rpc('meet_act', { p_id: m1.id, p_action: action, p_user: who?.id ?? null })
  r = await act(e, 'pick', f)
  assert.equal(r.people[0].state, 'none'); assert.equal(r.people[0].picked, true)
  assert.equal((await act(f, 'get')).people[0].picked_me, true)
  r = await act(f, 'pick', e)
  assert.ok(r.room); assert.equal(r.people[0].state, 'friend')
  assert.equal((await e.rpc('contacts')).friends[0].source.by, 'meet')
  await fails(d.rpc('meet_act', { p_id: m1.id, p_action: 'get' }), 'LINK_GONE')
  await act(e, 'leave')
  assert.equal((await act(f, 'get')).people.length, 0)
  await db.query('update warmth_link_meets set expires_at = now()')
  await fails(act(f, 'pick', e), 'LINK_GONE')
  ok('面對面：同一組數字才看得到對方，兩邊都點才成為好友，過期就結束')

  // ---------- 群成員與名片 ----------
  const room = (await a.call('group_create', '日系同好', [b.id, c.id])).room
  await a.call('invite', room, [d.id])
  r = await look(c, b.id, 'member')
  assert.equal(r.found, true)
  await b.rpc('privacy', { p_options: { group: false } })
  assert.deepEqual(await look(c, b.id, 'member'), { found: false, why: 'closed' })
  assert.equal((await look(e, b.id, 'member')).found, false, '不在同一個群就看不到')
  const f1 = await join('舊友一'), f2 = await join('舊友二')
  await f1.call('request', f2.code, '')
  assert.equal((await look(f2, f1.id, 'member')).person.state, 'pending_in', '有人來申請：可以先看對方名片')
  await f2.call('respond', (await f2.call('requests')).incoming[0].id, true)
  assert.equal((await look(f1, f2.id, 'member')).person.state, 'friend', '好友不用同群就能看名片')
  ok('群成員頭像可以看名片加好友，對方可以關掉')

  // ---------- 標籤、分組 ----------
  await fails(b.rpc('folder_save', { p_id: folder, p_name: '同好', p_parent: sub }), 'LINK_BAD')
  const deep3 = (await b.rpc('folder_save', { p_name: '三', p_parent: sub })).id
  const deep4 = (await b.rpc('folder_save', { p_name: '四', p_parent: deep3 })).id
  await fails(b.rpc('folder_save', { p_name: '五', p_parent: deep4 }), 'LINK_LIMIT')
  await b.rpc('folder_drop', { p_id: sub })
  mine = (await b.rpc('contacts'))
  assert.equal(mine.friends[0].folder, folder, '刪掉分組後好友往上一層')
  assert.equal(mine.folders.find((x) => x.id === deep3).parent, folder)
  await b.rpc('tag_save', { p_id: tag, p_name: '畫師', p_members: [] })
  assert.equal((await b.rpc('contacts')).friends[0].tags.length, 0)
  await fails(a.rpc('tag_save', { p_id: tag, p_name: '偷改' }), 'LINK_NOT_FOUND')
  await fails(a.rpc('friend_set', { p_friend: b.id, p_patch: { folder } }), 'LINK_NOT_FOUND')
  await b.rpc('friend_set', { p_friend: a.id, p_patch: { special: true, hidden: true, memo: '對花生過敏', ring: 'chime' } })
  mine = (await b.rpc('contacts')).friends[0]
  assert.ok(mine.special && mine.hidden); assert.equal(mine.memo, '對花生過敏')
  assert.ok(!JSON.stringify(await a.rpc('contacts')).includes('花生'), '私人筆記只有自己看得到')
  ok('標籤與四層分組只屬於自己，刪分組不會刪好友')

  // ---------- 不讓人拉進群 ----------
  await a.rpc('friend_set', { p_friend: b.id, p_patch: { remark: '小晴' } }); await b.rpc('friend_set', { p_friend: a.id, p_patch: { invites: false } })
  await assert.rejects(a.rpc('group_create', { p_name: '讀書會', p_ids: [b.id] }), (e) => /^LINK_NO_INVITE: 「小晴」未開放群聊邀請$/.test(e.message), '要說出是誰，用我自己取的備註')
  await b.rpc('friend_set', { p_friend: a.id, p_patch: { invites: true } }); assert.ok((await a.rpc('group_create', { p_name: '讀書會', p_ids: [b.id] })).room)
  await a.rpc('friend_set', { p_friend: b.id, p_patch: { remark: '' } })
  ok('關掉「允許邀請入群」：邀請的人看得到是哪一位')

  // ---------- 共同暱稱與紀念日 ----------
  r = await a.rpc('pair_nick', { p_friend: b.id, p_action: 'offer', p_nick: '月光同盟' })
  assert.deepEqual(r, { nick: '', want: '月光同盟', mine: true })
  await fails(a.rpc('pair_nick', { p_friend: b.id, p_action: 'accept' }), 'LINK_GONE')
  await b.rpc('pair_nick', { p_friend: a.id, p_action: 'accept' })
  assert.equal((await a.rpc('contacts')).friends.find((x) => x.id === b.id).nick, '月光同盟')
  const day = (p, who, action, id, data) => p.rpc('day', { p_friend: who.id, p_action: action, p_id: id ?? null, p_data: data ?? {} })
  await day(a, b, 'save', null, { title: '偷偷準備生日', day: '2027-05-01' })
  assert.equal((await b.rpc('days')).days.length, 0)
  const both = (await day(a, b, 'save', null, { title: '第一次一起看展', day: '2026-12-01', shared: true, yearly: true, kind: 'event' })).id
  r = (await b.rpc('days', { p_friend: a.id })).days
  assert.equal(r[0].state, 'wait'); assert.equal(r[0].mine, false)
  await fails(day(b, a, 'save', both, { title: '改掉', day: '2026-12-02' }), 'LINK_FORBIDDEN')
  await day(b, a, 'accept', both)
  assert.equal((await a.rpc('days', { p_friend: b.id })).days.find((x) => x.id === both).state, 'ok')
  await fails(day(a, b, 'save', null, { title: '', day: '2026-12-02' }), 'LINK_BAD')
  const pulse = async (p) => Number((await run('select rev from warmth_friend_pulse where pid=$1', p.id))[0].rev)
  const back = (await day(a, b, 'save', null, { title: '先給你看', day: '2027-02-01', shared: true })).id, before = await pulse(b)
  await day(a, b, 'save', back, { title: '先給你看', day: '2027-02-01', shared: false })
  assert.ok(await pulse(b) > before, '改回只給自己看，對方的畫面也要更新')
  assert.ok(!(await b.rpc('days')).days.some((x) => x.id === back))
  await day(a, b, 'drop', back)
  await day(b, a, 'drop', both)
  assert.equal((await a.rpc('days')).days.length, 1)
  ok('共同暱稱與共享紀念日都要對方同意，自己的紀念日對方看不到')

  // ---------- 狀態 ----------
  await a.rpc('mood', { p_mood: { key: 'custom', text: '在漫展', emoji: '🌸', minutes: 60 } })
  assert.equal((await run('select topic from warmth_friend_pulse where pid=$1', b.id))[0].topic, 'mood', '換狀態用自己的主題，聊天列表不用整份重抓')
  assert.equal((await b.rpc('contacts')).friends[0].mood.text, '在漫展')
  await db.query("update warmth_link_profiles set mood = jsonb_set(mood,'{until}',to_jsonb(now() - interval '1 second')) where id=$1", [a.id])
  assert.equal((await b.rpc('contacts')).friends[0].mood, null)
  await a.rpc('mood', { p_mood: { key: 'study' } })
  await a.rpc('privacy', { p_options: { mood: false } })
  assert.equal((await b.rpc('contacts')).friends[0].mood, null)
  assert.equal((await a.rpc('hello')).mood.key, 'study')
  await fails(a.rpc('mood', { p_mood: { key: 'hack' } }), 'LINK_BAD')
  ok('狀態到時間自動消失，也能設定不給人看')

  // ---------- 受保護帳號 ----------
  const kid = await join('小朋友')
  await db.query("insert into warmth_caps(user_id,caps) select user_id,'{\"minor\":true}' from warmth_link_profiles where id=$1", [kid.id])
  assert.equal((await look(b, kid.handle)).found, false)
  assert.equal((await look(b, String(kid.num))).found, false)
  assert.equal((await kid.rpc('privacy', { p_options: { handle: true, phone: true, strangers: true } })).strangers, false)
  await fails(kid.rpc('invite_new', { p_opts: { auto: true } }), 'LINK_SAFETY')
  await fails(kid.rpc('meet', { p_code: '4827' }), 'LINK_PROTECTED')
  assert.equal((await look(b, kid.code)).found, true, '本人給的好友碼仍然可以')
  // 留了號碼：送的人看到的結果跟平常一樣（不會知道對方的年齡），受保護的帳號看到的是記號
  assert.equal((await apply(b, kid, '加我 0912-345 678')).state, 'pending_out')
  assert.equal((await b.rpc('requests')).outgoing.find((r) => r.to.id === kid.id).note, '加我 0912-345 678')
  assert.equal((await kid.rpc('requests')).incoming[0].note, '加我 ＊＊＊ ')
  const kept = await db.query('select public.warmth_link__export_add($1) v', [kid.id]); assert.ok(!JSON.stringify(kept.rows[0].v).includes('0912'), '匯出也一樣')
  ok('受保護帳號搜尋不到，只能用本人給的碼')

  // ---------- 封鎖、刪除、註銷 ----------
  await a.rpc('block', { p_user: b.id })
  assert.equal((await look(b, 'Aise_0307')).found, false)
  assert.equal((await run('select count(*)::int n from warmth_link_pairs'))[0].n, 0)
  assert.equal((await run('select count(*)::int n from warmth_link_days'))[0].n, 0, '不再是好友，兩個人的紀念日一起收走')
  assert.equal((await run('select count(*)::int n from warmth_link_tag_members where friend=$1', a.id))[0].n, 0)
  await db.query('delete from auth.users where id=$1', [a.uid])
  await db.query('delete from warmth_link_profiles where id=$1', [a.id])
  assert.deepEqual(await e.rpc('handle_set', { p_handle: 'aise_0307' }), { taken: true })
  await db.query("update warmth_link_old_handles set until = now() - interval '1 second'")
  assert.equal((await e.rpc('handle_set', { p_handle: 'Aise_0307' })).handle, 'Aise_0307')
  ok('封鎖後找不到人；註銷的虹信號 30 天後才放出來')

  // ---------- 權限 ----------
  const open = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open, [], '內部函式不開放')
  const anon = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_%' and has_function_privilege('anon',p.oid,'execute')`)
  assert.deepEqual(anon, [])
  const tables = await run(`select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'warmth\\_link\\_%' and (not c.relrowsecurity or has_table_privilege('authenticated',c.oid,'select') or has_table_privilege('anon',c.oid,'select'))`)
  assert.deepEqual(tables, [])
  ok('資料表都開了 RLS 且不能直接讀；內部函式與未登入都不能呼叫')
})

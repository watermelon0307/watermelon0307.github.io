// 添加好友的資料庫規則（第二輪）：來源記得對不對、邀請壞掉的原因、共同好友、陌生訊息與一鍵檢舉、通知不洩漏內容、面對面換號碼、匯出與清理。
// 基本規則在 contacts.sql.test.mjs。只用本機的臨時 PostgreSQL，不連網。
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session }) => {
  const again = async () => db.query(await readFile(new URL('../../supabase/migrations/20270403_warmth_link_contacts.sql', import.meta.url), 'utf8'))
  await db.query('alter table auth.users add column if not exists phone text')
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await db.query(`create table if not exists public.warmth_push_subs(user_id uuid); create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text not null, body text not null, url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows, one = async (sql, ...v) => (await run(sql, ...v))[0]?.v
  const join = async (name, minor) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.look = (key, by = 'auto') => p.rpc('lookup', { p_by: by, p_key: key })
    p.apply = (to, note = '', opts = {}) => p.rpc('apply', { p_user: to.id, p_note: note, p_opts: opts })
    p.friends = async () => (await p.rpc('contacts')).friends
    if (minor) await db.query("insert into warmth_caps(user_id,caps) values($1,'{\"minor\":true}') on conflict (user_id) do update set caps = excluded.caps", [p.uid])
    return p
  }
  const pal = async (x, y) => { await x.look(y.code, 'code'); await x.apply(y); const q = (await y.rpc('requests')).incoming.find((r) => r.from.id === x.id); return (await y.rpc('respond', { p_id: q.id, p_accept: true })).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), d = await join('Akira'), e = await join('路人'), kid = await join('小朋友', true)

  // ---------- 來源 ----------
  await pal(a, b); await pal(a, c); await pal(b, c)
  const g1 = (await a.call('group_create', '日系同好', [b.id])).room, g2 = (await a.call('group_create', '漫展認識的', [b.id, c.id])).room
  await b.call('invite', g1, [c.id]).catch(() => {})
  const f = await join('新朋友'); await pal(a, f); await a.call('invite', g1, [f.id]); await a.call('invite', g2, [f.id])
  let r = await f.look(b.id + ':' + g2, 'member')
  assert.equal(r.person.state, 'none'); await f.apply(b, '群裡看到你的')
  assert.deepEqual((({ by, ref }) => ({ by, ref }))((await b.rpc('requests')).incoming[0].source), { by: 'member', ref: '漫展認識的' }, '從哪個群點的就記哪個群')
  assert.equal((await f.look(b.id + ':' + 'x'.repeat(8), 'member')).found, false)
  await f.look(b.code, 'qr'); await f.rpc('request_cancel', { p_id: (await f.rpc('requests')).outgoing[0].id }); await f.apply(b, '掃到你的二維碼')
  r = (await b.rpc('requests')).incoming[0]; assert.equal(r.source.by, 'qr')
  await b.rpc('respond', { p_id: r.id, p_accept: true })
  assert.equal((await f.friends()).find((x) => x.id === b.id).source.by, 'qr')
  ok('來源記得是哪個群、是不是掃二維碼')

  // ---------- 邀請：停用、過期、用完各說各的；備忘只有自己看得到 ----------
  const mk = async (p, opts) => (await p.rpc('invite_new', { p_opts: opts })).invites[0]
  let inv = await mk(a, { title: '偷偷取的名字', uses: 1, hours: 2 })
  assert.deepEqual(await e.look('ZZZZZZZZZZ', 'invite'), { found: false, why: 'gone' })
  r = await e.look(inv.code, 'invite'); assert.equal(r.person.id, a.id); assert.ok(!JSON.stringify(r).includes('偷偷'), '備忘不給對方看')
  await e.apply(a, '嗨', { remark: '瀨瀨' })
  assert.ok(!JSON.stringify(await e.rpc('requests')).includes('偷偷'))
  assert.equal((await a.rpc('requests')).incoming[0].source.ref, '偷偷取的名字')
  r = await e.look(inv.code, 'invite'); assert.equal(r.found, true, '已經在申請的人再點一次還是看得到名片'); assert.equal(r.person.state, 'pending_out'); assert.equal(r.invite, null)
  assert.deepEqual(await d.look(inv.code, 'invite'), { found: false, why: 'used' })
  await a.rpc('respond', { p_id: (await a.rpc('requests')).incoming[0].id, p_accept: true })
  assert.ok(!JSON.stringify(await e.friends()).includes('偷偷')); assert.equal((await a.friends()).find((x) => x.id === e.id).source.ref, '偷偷取的名字')
  inv = await mk(a, { uses: 5, hours: 1 }); await db.query("update warmth_link_invites set expires_at = now() - interval '1 second' where code = $1", [inv.code])
  assert.deepEqual(await d.look(inv.code, 'invite'), { found: false, why: 'expired' })
  inv = await mk(a, { uses: 5, hours: 1 }); await fails(d.rpc('invite_drop', { p_code: inv.code }).then(async () => { assert.equal((await d.look(inv.code, 'invite')).found, true, '別人停用不了我的'); throw new Error('LINK_OK') }), 'LINK_OK')
  await a.rpc('invite_drop', { p_code: inv.code }); assert.deepEqual(await d.look(inv.code, 'invite'), { found: false, why: 'gone' })
  // 免審核：順手填的備註、標籤、分組、權限一起生效；填了不存在的分組也不能害好友加不成
  const tag = (await d.rpc('tag_save', { p_name: '繪師' })).id, folder = (await d.rpc('folder_save', { p_name: '同好' })).id
  inv = await mk(a, { auto: true, hours: 1 }); await d.look(inv.code, 'invite')
  assert.equal((await d.apply(a, '', { remark: '藍藍', tags: [tag], folder, see_me: false })).state, 'friend')
  r = (await d.friends())[0]; assert.deepEqual([r.remark, r.tags, r.folder, r.see_me], ['藍藍', [tag], folder, false])
  inv = await mk(b, { auto: true, hours: 1 }); await d.look(inv.code, 'invite')
  assert.equal((await d.apply(b, '', { folder: '00000000-0000-4000-8000-000000000000', tags: ['nope'] })).state, 'friend')
  ok('邀請連結：停用、過期、用完分得出來；備忘不外洩；免審核的邀請會套用備註與分組')

  // ---------- 名片、群成員不占搜尋次數 ----------
  const g = await join('搜尋狂'); await pal(a, g); await a.call('invite', g2, [g.id])
  for (let i = 0; i < 40; i++) await g.look('nobody_' + i)
  await fails(g.look('nobody_x'), 'LINK_RATE')
  assert.equal((await g.look(c.id + ':' + g2, 'member')).found, true)
  ok('搜尋有次數上限，看群成員的名片不受影響')

  // ---------- 共同好友 ----------
  const lone = await join('只有一面之緣')
  assert.deepEqual(await lone.rpc('mutuals', { p_user: a.id }), [], '沒看過名片的人查不到')
  await d.look(c.code, 'code')
  assert.deepEqual((await d.rpc('mutuals', { p_user: c.id })).map((x) => x.nickname).sort(), ['藍瀨', '阿落'].sort())
  assert.equal((await d.look(c.code, 'code')).person.mutual, 2)
  await b.rpc('privacy', { p_options: { mutual: false } })
  assert.deepEqual((await d.rpc('mutuals', { p_user: c.id })).map((x) => x.nickname), ['藍瀨'], '不想被列出來的人就不列'); assert.equal((await d.look(c.code, 'code')).person.mutual, 1)
  await c.rpc('privacy', { p_options: { mutual: false } })
  assert.deepEqual(await d.rpc('mutuals', { p_user: c.id }), []); assert.equal((await d.look(c.code, 'code')).person.mutual, null)
  await c.rpc('privacy', { p_options: { mutual: true } }); await b.rpc('privacy', { p_options: { mutual: true } })
  await pal(kid, a); assert.equal((await d.look(kid.code, 'code')).person.mutual, null, '受保護的帳號不說共同好友')
  assert.deepEqual(await d.rpc('mutuals', { p_user: kid.id }), [])
  ok('共同好友：數字和名單一致，三方任何一個人不想公開就不列')

  // ---------- 陌生訊息 ----------
  const s1 = await join('陌生人')
  await s1.look(a.handle)
  await fails(s1.apply(a, '看這裡 https://x.test', { talk: true }), 'LINK_SAFETY')
  await fails(s1.apply(a, 'www.x.test'), 'LINK_SAFETY')
  await s1.apply(a, '請問委託還開放嗎', { talk: true })
  const talk = (await a.rpc('requests')).strangers[0], note = (p, t) => p.rpc('request_note', { p_id: talk.id, p_body: t })
  assert.equal(talk.from.nickname, '陌生人')
  await note(s1, '第二句'); await note(s1, '第三句'); await fails(note(s1, '第四句'), 'LINK_RATE')
  await a.rpc('privacy', { p_options: { strangers: false } })
  await note(a, '有喔'); await note(s1, '太好了')   // 對方回過話，之後關掉陌生訊息也能把話說完
  assert.ok(new Date((await a.rpc('requests')).strangers[0].expires) - Date.now() > 20 * 864e5, '願意聊就不會七天就不見')
  await a.rpc('privacy', { p_options: { strangers: true } })
  assert.equal((await s1.rpc('rooms')).rooms.length, 0)
  r = await a.rpc('respond', { p_id: talk.id, p_accept: true }); assert.equal(r.state, 'pending_out')
  assert.equal((await s1.rpc('requests')).incoming[0].source.by, 'talk', '從陌生訊息認識的，不要寫成群聊')
  assert.equal((await one("select count(*)::int v from warmth_link_friends where user_id=$1 and friend_id=$2", a.id, s1.id)), 0)
  // 受保護的帳號：不能傳、也收不到
  await kid.look(b.code, 'code'); await fails(kid.apply(b, '你好', { talk: true }), 'LINK_PROTECTED')
  await s1.look(kid.code, 'code'); await fails(s1.apply(kid, '你好', { talk: true }), 'LINK_FORBIDDEN')
  await s1.apply(kid, '我是你同學'); const kq = (await kid.rpc('requests')).incoming[0]
  await fails(s1.rpc('request_note', { p_id: kq.id, p_body: '在嗎' }), 'LINK_FORBIDDEN')   // 不說破對方是受保護的帳號
 ; await fails(kid.rpc('request_note', { p_id: kq.id, p_body: '你是誰' }), 'LINK_PROTECTED')
  ok('陌生訊息：不能傳連結、回覆前三句、不進聊天列表、受保護的帳號完全隔開')

  // ---------- 一鍵檢舉加封鎖 ----------
  const bad = await join('騷擾的人')
  await bad.look(b.code, 'code'); await bad.apply(b, '加一下', { talk: true }); const bq = (await b.rpc('requests')).strangers[0]
  await bad.rpc('request_note', { p_id: bq.id, p_body: '不回就一直傳' })
  await fails(c.rpc('request_report', { p_id: bq.id, p_reason: '騷擾' }), 'LINK_NOT_FOUND'); await fails(b.rpc('request_report', { p_id: bq.id, p_reason: '看不順眼' }), 'LINK_BAD')
  await b.rpc('request_report', { p_id: bq.id, p_reason: '騷擾' })
  r = (await run('select * from warmth_friend_reports where target=$1', bad.id))[0]
  assert.equal(r.reason, '騷擾'); assert.equal(r.evidence, '加一下\n不回就一直傳'); assert.equal(r.reporter, b.id)
  assert.equal((await b.rpc('requests')).strangers.length, 0); assert.equal((await bad.look(b.handle)).found, false); assert.equal((await bad.look(b.code, 'code')).found, false)
  await bad.apply(b, '再來'); assert.equal((await b.rpc('requests')).incoming.length, 0)
  ok('一次完成檢舉與封鎖：附上對方寫的話，之後對方找不到人')

  // ---------- 手機聯絡人 ----------
  assert.equal((await kid.rpc('hello')).minor, true, '自己知道自己是受保護的帳號，入口一開始就不出現'); assert.equal((await b.rpc('hello')).minor, undefined)
  await fails(kid.rpc('phones', { p_phones: ['+886912345678'] }), 'LINK_PROTECTED')
  await fails(a.rpc('phones', { p_phones: Array.from({ length: 201 }, (_, i) => '+88691234' + i) }), 'LINK_BAD')
  await fails(kid.rpc('meet', { p_code: '4827' }), 'LINK_PROTECTED')
  ok('手機聯絡人與面對面不給受保護的帳號用')

  // ---------- 通知：只說有這件事 ----------
  const n1 = await join('收件人'), n2 = await join('申請人'), queue = (p) => run('select * from warmth_push_queue where user_id=$1 order by id', p.uid)
  await db.query('delete from warmth_push_queue'); await db.query('insert into warmth_push_subs(user_id) values ($1),($2)', [n1.uid, n2.uid])
  await n1.rpc('ask', { p_question: '我們在哪裡認識？' })
  await n2.look(n1.code, 'code'); await n2.apply(n1, '這是秘密的驗證訊息', { answer: '這是秘密的回答' })
  let p = await queue(n1); assert.equal(p.length, 1); assert.equal(p[0].body, '申請人 想加你為好友'); assert.equal(p[0].url, '/link/social/requests'); assert.ok(!JSON.stringify(p).includes('秘密'))
  await n1.rpc('request_seen'); assert.ok((await queue(n1))[0].cancelled_at, '看過就不再通知')
  r = await n1.rpc('respond', { p_id: (await n1.rpc('requests')).incoming[0].id, p_accept: true })
  p = await queue(n2); assert.equal(p[0].body, '通過了你的好友申請'); assert.equal(p[0].url, '/link/room/' + r.room)
  await db.query('delete from warmth_push_queue'); await n1.rpc('pref_set', { p_key: 'notify', p_value: { request: false } })
  await s1.look(n1.code, 'code'); await s1.apply(n1, '哈囉', { answer: '展場' }); assert.equal((await queue(n1)).length, 0, '關掉「好友申請」的通知就不送')
  await s1.look(n2.code, 'code'); await s1.apply(n2, '秘密的第一句', { talk: true }); p = await queue(n2)
  assert.equal(p[0].title, '陌生訊息'); assert.ok(!JSON.stringify(p).includes('秘密') && !JSON.stringify(p).includes('陌生人'), '陌生訊息連名字都不上鎖屏'); assert.equal(p[0].url, '/link/social/strangers')
  // 撤回再送：申請照樣在，但同一個人一天只敲一次
  const n3 = await join('敲門人'), sent = async () => (await n3.rpc('requests')).outgoing.find((x) => x.to.id === n2.id)
  await db.query('delete from warmth_push_queue'); await n3.look(n2.code, 'code')
  for (let i = 0; i < 4; i++) { assert.equal((await n3.apply(n2, '第 ' + i + ' 次')).state, 'pending_out'); if (i < 3) await n3.rpc('request_cancel', { p_id: (await sent()).id }); await db.query("update warmth_push_queue set id = 'old' || id where id not like 'old%'") }
  assert.equal((await queue(n2)).length, 1, '四次申請只推播一次'); assert.equal((await n2.rpc('requests')).incoming.filter((x) => x.from.id === n3.id).length, 1)
  const n4 = await join('先招呼再申請'); await n4.look(n2.code, 'code'); await n4.apply(n2, '嗨', { talk: true }); await db.query('delete from warmth_push_queue'); await n4.apply(n2, '想加你')
  p = await queue(n2); assert.equal(p.length, 1); assert.equal(p[0].title, '新的朋友', '當天打過招呼，申請還是要通知（打招呼、申請各算一次）')
  ok('通知只說有這件事，不放驗證訊息、回答與陌生人的話；撤回再送不會一直敲')

  // ---------- 面對面 ----------
  const m1 = await a.rpc('meet', { p_code: '4096' }); await b.rpc('meet', { p_code: '4096' })
  const m2 = await b.rpc('meet', { p_code: '7315' })
  assert.notEqual(m1.id, m2.id); assert.equal((await a.rpc('meet_act', { p_id: m1.id, p_action: 'get' })).people.length, 0, '換一組數字就離開原本那一組')
  await fails(b.rpc('meet_act', { p_id: m1.id, p_action: 'get' }), 'LINK_GONE')
  await bad.rpc('meet', { p_code: '7315' }); assert.equal((await b.rpc('meet_act', { p_id: m2.id, p_action: 'get' })).people.length, 0, '封鎖的人就算輸入一樣的數字也互相看不到')
  await fails(bad.rpc('meet_act', { p_id: m2.id, p_action: 'pick', p_user: b.id }), 'LINK_NOT_FOUND')
  ok('面對面：一次只在一組數字裡，封鎖的人互相看不到')

  // ---------- 匯出與清理 ----------
  const mine = await one('select public.warmth_link__export_add($1) v', n2.id), out = JSON.stringify(mine)
  assert.ok(out.includes('這是秘密的驗證訊息')); assert.equal(mine.requests.find((x) => x.kind === 'talk').name, '陌生人')
  await e.look(b.code, 'code'); await e.apply(b, '認識一下'); await b.rpc('respond', { p_id: (await b.rpc('requests')).incoming.find((x) => x.from.id === e.id).id, p_accept: false })
  assert.equal((await one('select public.warmth_link__export_add($1) v', e.id)).requests.find((x) => x.name === '阿落').status, 'pending', '匯出也不洩漏被婉拒')
  assert.ok(!JSON.stringify(await one('select public.warmth_link__export_add($1) v', e.id)).includes('偷偷'))
  await db.query("update warmth_link_requests set decided_at = now() - interval '91 days', expires_at = now() - interval '84 days' where status <> 'pending'")
  await db.query("update warmth_link_requests set expires_at = now() - interval '1 second' where status = 'pending'")
  await db.query("update warmth_link_looks set at = now() - interval '31 days'")
  await db.query('select public.warmth_link__add_sweep()')
  assert.equal(await one("select count(*)::int v from warmth_link_requests where status <> 'expired'"), 0); assert.equal(await one('select count(*)::int v from warmth_link_looks'), 0)
  assert.ok((await one('select count(*)::int v from warmth_link_friends')) > 10, '清理不會動到好友')
  ok('匯出自己的邀請與申請；三個月前的申請連同陌生訊息一起清掉')

  // ---------- 重跑、權限 ----------
  await again(); await again()
  const open = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open, []); assert.equal(await one("select has_function_privilege('anon','public.warmth_link_mutuals(uuid)','execute') v"), false)
  await fails(a.rpc('_export_add', { p_me: b.id }), 'permission denied')
  assert.equal((await a.friends()).some((x) => x.id === b.id), true)
  ok('重跑兩次不出錯，內部函式不能直接呼叫')
})

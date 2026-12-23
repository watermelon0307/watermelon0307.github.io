// 朋友圈的往來：投票、問答、匿名箱、共同動態、年度回顧。重點：匿名真的查不到、共同動態取最嚴的範圍。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270427_warmth_link_moments_more.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const J = JSON.stringify, rest = () => db.query('delete from public.warmth_link_rate')
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); await y.call('respond', q.id, true); await x.call('moment_allow', [y.id]); await y.call('moment_allow', [x.id]) }
  const post = (p, x) => p.call('moment_post', J({ see: 'friends', ...x }))
  const sees = async (p, m) => { try { return (await p.call('moment', m)).id === m } catch (e) { assert.ok(e.message.startsWith('LINK_NOT_FOUND'), e.message); return false } }
  const feed = async (p, ...a) => (await p.call('moments', ...a)).list.map((x) => x.id)
  const file = async (p) => { const m = id(); await p.call('media_put', m, 'data:image/png;base64,' + Buffer.from('photo').toString('base64'), '{"w":1200,"h":900}'); return m }
  const pulse = (p) => one('select rev::text v from public.warmth_friend_pulse where pid = $1', p.id)
  const arrive = () => db.query("update public.warmth_link_asks set show_at = now() - interval '1 second' where show_at > now()")   // 假裝過了隨機的那段時間
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)')

  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), d = await person('若葉'), z = await person('路人')
  await pal(a, b); await pal(a, c); await pal(a, d); await pal(b, d)

  // ---------- 投票 ----------
  const soon = new Date(Date.now() + 864e5).toISOString()
  await fails(post(a, { type: 'poll', text: '去哪', data: { opts: ['海', ' 海 '] } }), 'LINK_BAD'); await fails(post(a, { type: 'poll', text: '', data: { opts: ['海', '山'] } }), 'LINK_BAD'); await fails(post(a, { type: 'poll', text: '去哪', data: { opts: ['海', '山'], ends: '2020-01-01' } }), 'LINK_BAD')
  const p1 = (await post(a, { type: 'poll', text: '去哪', data: { opts: ['海', '山', '家'], ends: soon, evil: 1 } })).id
  let v = await b.call('moment', p1); assert.deepEqual([v.data.n, v.data.sum, v.data.who, v.data.evil], [0, undefined, undefined, undefined])
  await fails(b.call('vote', p1, [0, 1]), 'LINK_BAD'); await fails(z.call('vote', p1, [0]), 'LINK_NOT_FOUND')
  await b.call('vote', p1, [0]); await d.call('vote', p1, [1]); v = await c.call('moment', p1); assert.deepEqual([v.data.n, v.data.sum], [2, undefined], '沒投之前只知道幾個人投了')
  v = await c.call('vote', p1, [0]); assert.deepEqual(v.data.sum, [2, 1, 0]); assert.deepEqual(v.data.who, [[c.id], [], []], 'Akira 不認識藍瀨和若葉：數字對，名單只有自己'); v = await a.call('moment', p1); assert.deepEqual(v.data.who, [[b.id, c.id], [d.id], []]); assert.ok(v.people[b.id])
  v = await b.call('vote', p1, [2]); assert.deepEqual(v.data.sum, [1, 1, 1], '可以改票'); await fails(a.call('moment_edit', p1, J({ text: '改題目' })), 'LINK_BAD'); assert.deepEqual((await a.call('moment_edit', p1, J({ data: { opts: ['x', 'y'] } }))).data.opts, ['海', '山', '家'], '投過就改不了選項')
  await fails(b.call('vote_end', p1), 'LINK_NOT_FOUND'); await a.call('vote_end', p1); await fails(b.call('vote', p1, [0]), 'LINK_BAD'); ok('投票：單選、改票、截止；沒投看不到結果，名單只列彼此認識的人')
  const p2 = (await post(a, { type: 'poll', text: '匿名', data: { opts: ['好', '不好'], multi: true, anon: true } })).id; const r0 = await pulse(a)
  await b.call('vote', p2, [0, 1]); await c.call('vote', p2, [1]); assert.equal(await pulse(a), r0, '匿名票不即時通知作者'); v = await a.call('moment', p2); assert.deepEqual([v.data.n, v.data.few, v.data.sum], [2, true, undefined], '不到 3 票，連作者都看不到分布')
  await d.call('vote', p2, [1]); v = await a.call('moment', p2); assert.deepEqual([v.data.sum, v.data.who, v.data.pids], [[1, 3], undefined, undefined]); assert.ok(![b, c, d].some((x) => J(v).includes(x.id))); ok('匿名投票：滿 3 票才有分布，資料裡沒有任何投票的人')

  // ---------- 匿名箱 ----------
  await rest(); const say = (p, text, x = {}) => p.call('ask_send', J({ user: a.id, text, key: id(), ...x })), box = (p, ...x) => p.call('asks_in', ...x)
  assert.equal((await a.call('box')).live, false, '預設關'); await fails(say(b, '哈囉'), 'LINK_NOT_FOUND'); await a.call('box', J({ live: true, title: '想問我什麼' }))
  const seen = await b.call('box_of', a.id); assert.deepEqual([seen.live, seen.title, seen.few, seen.left], [true, '想問我什麼', true, 3]); assert.ok(!('code' in seen)); await fails(z.call('box_of', a.id), 'LINK_NOT_FOUND')
  const r1 = await pulse(a); await db.query('delete from public.warmth_link_moment_notes'); const key = id(), s1 = await say(b, '最近在忙什麼？', { key }); assert.equal((await say(b, '最近在忙什麼？', { key })).id, s1.id, '重送不會變兩則')
  assert.equal(await pulse(a), r1, '收的人不會即時知道'); assert.equal((await box(a)).list.length, 0, '還沒到時間'); const wait = Number(await one('select extract(epoch from show_at - at)::int v from public.warmth_link_asks where id = $1', s1.id)); assert.ok(wait >= 300 && wait <= 2700)
  assert.equal(await one('select count(*)::int v from public.warmth_link_moment_notes'), 0, '不寫互動消息'); assert.equal((await b.call('asks_out')).list[0].way, true)
  await say(c, '你喜歡海還是山'); await say(d, '推薦一本書'); await arrive()
  let got = await box(a); assert.equal(got.list.length, 3); for (const x of got.list) assert.deepEqual(Object.keys(x).sort(), ['anon', 'day', 'id', 'new', 'text'], '只有這幾個欄位'); assert.match(got.list[0].day, /^\d{4}-\d\d-\d\d$/); assert.deepEqual(got.list.map((x) => x.id), got.list.map((x) => x.id).sort(), '同一天的順序是編號（亂數），不是先後')
  const clean = (x, why) => { for (const p of [b, c, d]) assert.ok(!J(x).includes(p.id) && !J(x).includes(p.nickname), why) }
  clean(got, '信箱'); clean(await one('select public.warmth_link__export_moments_more($1) v', a.id), '匯出'); clean(await a.call('moment_notes'), '通知'); clean(await a.call('moment_desk'), '數字'); assert.equal((await a.call('moment_desk')).anon, 0, '看過了')
  // 分頁也照同一個順序，不多不少
  const pg1 = await box(a, 'new', null, 2), pg2 = await box(a, 'new', pg1.next, 2); assert.deepEqual([...pg1.list, ...pg2.list].map((x) => x.id), got.list.map((x) => x.id)); assert.equal(pg2.next, null)
  // 直接拿別人的編號、直接讀表格、直接叫內部函式都不行
  const direct = await session(a); await assert.rejects(direct.c.query('select sender from public.warmth_link_asks'), /permission denied/); await assert.rejects(direct.c.query('select public.warmth_link__ask_who($1)', [s1.id]), /permission denied/); await fails(b.call('ask_answer', s1.id, '我自己回'), 'LINK_NOT_FOUND')
  assert.equal(await one('select public.warmth_link__ask_who($1) v', s1.id), b.id, '平台查得到'); ok('匿名箱：欄位、順序、即時通知、互動消息、匯出都沒有投稿的人；平台查得到')

  const find = (list, text) => list.find((x) => x.text === text)
  // 回答
  await a.call('ask_answer', find(got.list, '最近在忙什麼？').id, '搬家', 'back'); const back = (await b.call('asks_out')).list[0]; assert.deepEqual([back.answer, back.new, back.post], ['搬家', true, undefined]); assert.equal((await b.call('asks_out')).list[0].new, undefined)
  const pub = await a.call('ask_answer', find(got.list, '你喜歡海還是山').id, '海', 'post', J({ see: 'friends', look: 2 })); assert.deepEqual([pub.type, pub.text, pub.data], ['anon', '海', { q: '你喜歡海還是山', look: 2 }]); clean(pub, '公開的那一則'); assert.ok((await feed(b)).includes(pub.id)); assert.equal((await c.call('asks_out')).list[0].post, pub.id); clean(await b.call('moment', pub.id).then((x) => ({ ...x, people: null })), '別人看到的')
  await fails(post(b, { type: 'anon', text: '假的', data: { q: '我自己編的' } }), 'LINK_BAD'); ok('只回覆、公開回答；不能自己編一則匿名提問')

  // 封鎖：一封一筆，不說是不是同一個人；一般封鎖、解除好友、註銷都不會讓信消失
  await rest(); await say(b, '第二則'); await say(c, '第三則'); await arrive(); got = await box(a); const keepN = got.list.length
  await a.call('ask_block', find(got.list, '第二則').id); assert.equal((await box(a)).list.length, keepN - 1, '別封沒有跟著動'); await rest(); await fails(say(b, '還能投嗎'), 'LINK_NOT_FOUND'); await say(d, '我沒事'); await arrive()
  const bl = await a.call('ask_blocks'); assert.deepEqual([bl.list.length, bl.list[0].line], [1, '第二則']); clean(bl, '封鎖名單'); await rest()
  const n0 = (await box(a)).list.length; await a.call('block', c.id); assert.equal((await box(a)).list.length, n0, '一般封鎖之後信還在：不然少掉哪一封就猜得到'); assert.ok(find((await box(a)).list, '第三則')); await fails(say(c, '又來'), 'LINK_NOT_FOUND')
  await a.call('ask_blocks', bl.list[0].id); await say(b, '解除之後'); assert.equal((await a.call('ask_blocks')).list.length, 0); ok('封鎖投稿者不透露身分、不透露哪幾封是同一個人；一般封鎖不讓信消失')

  // 防騷擾
  await rest(); await db.query('delete from public.warmth_link_asks where sender = $1', [b.id])
  for (const t of ['看這個 https://a.test', 'abc.com 很好用', '加我 line: haru', '打 0912-345-678', '打０９１２３４５６７８', '看abc.com看看', '＠someone_x']) await fails(say(b, t), 'LINK_BAD')
  await rest(); await say(b, '你是白 癡嗎'); await a.call('box', J({ words: ['前任'] })); await say(b, '你跟前任怎麼樣'); await rest(); await say(b, '一'); await rest(); await fails(say(b, '二'), 'LINK_LIMIT'); await arrive()
  got = await box(a); assert.ok(!find(got.list, '你是白 癡嗎') && !find(got.list, '你跟前任怎麼樣')); assert.equal(got.n.cut, 2); assert.equal((await box(a, 'cut')).list.length, 2); assert.ok((await b.call('asks_out')).list.every((x) => !('cut' in x)), '投的人不知道被過濾')
  await db.query("update public.warmth_link_asks set at = now() - interval '2 days'"); await rest(); await say(b, '間隔 1'); await say(b, '間隔 2'); await fails(say(b, '間隔 3'), 'LINK_RATE')
  // 三次檢舉停權
  await db.query('delete from public.warmth_link_asks where sender = $1', [d.id]); for (const t of ['壞一', '壞二', '壞三']) { await rest(); await say(d, t) } await arrive(); await rest(); got = await box(a)
  for (const t of ['壞一', '壞二', '壞三']) await a.call('ask_report', find(got.list, t).id, '騷擾', '')
  assert.equal(await one("select count(*)::int v from public.warmth_link_reports where kind = 'ask' and (target is not null or evidence::text like '%' || $1 || '%')", d.id), 0, '檢舉紀錄裡也不寫是誰')
  await db.query("update public.warmth_link_asks set at = now() - interval '2 days'"); await rest(); await fails(say(d, '還來'), 'LINK_FORBIDDEN'); assert.ok((await d.call('box_of', a.id)).ban); await db.query("update public.warmth_link_reports set state = 'kept' where id = (select max(id) from public.warmth_link_reports)"); await say(d, '其中一則沒問題'); ok('連結、電話、帳號擋掉；不友善的進「已過濾」；每天、間隔、三次檢舉停權')

  // 誰可以投：好友的好友、連結、受保護帳號
  await rest(); const f = await person('朋友的朋友'); await pal(d, f); await db.query('insert into public.warmth_link_looks(viewer, pid, via) values ($1,$3,$4), ($2,$3,$4)', [f.id, z.id, a.id, 'code']); await fails(say(f, '嗨'), 'LINK_NOT_FOUND')
  await a.call('box', J({ who: 'fof' })); await say(f, '嗨'); await fails(say(z, '嗨'), 'LINK_NOT_FOUND'); const code = (await a.call('box', J({ who: 'link' }))).code; await fails(say(z, '嗨'), 'LINK_NOT_FOUND'); assert.equal((await z.call('box_of', null, code)).live, true); await z.call('ask_send', J({ code, text: '從連結來的' }))
  await a.call('box', J({ renew: true })); await fails(z.call('box_of', null, code), 'LINK_NOT_FOUND')
  const kid = await person('小朋友'); await pal(kid, b); await db.query(`insert into public.warmth_caps values ($1, '{"minor":true}')`, [kid.uid]); await fails(kid.call('box', J({ who: 'link' })), 'LINK_PROTECTED'); assert.equal((await kid.call('box', J({ live: true }))).who, 'friends')
  await db.query("update public.warmth_link_boxes set who = 'link' where pid = $1", [kid.id]); const kc = await one('select code v from public.warmth_link_boxes where pid = $1', kid.id); await fails(z.call('box_of', null, kc), 'LINK_NOT_FOUND'); await b.call('ask_send', J({ user: kid.id, text: '好友可以' })); ok('好友的好友、連結、換連結；受保護帳號只收好友')

  // ---------- 問答動態 ----------
  await rest(); const q = (await post(a, { type: 'ask', text: '問我旅行的事', data: { anon: true } })).id, ask = (p, text, anon) => p.call('ask_send', J({ moment: q, text, anon }))
  await fails(ask(a, '自己問'), 'LINK_BAD'); await fails(ask(z, '路人'), 'LINK_NOT_FOUND'); await db.query("delete from public.warmth_link_moment_notes"); await ask(b, '去過冰島嗎', false); await ask(d, '最想忘記的一次？', true)
  assert.deepEqual((await db.query('select actor, kind from public.warmth_link_moment_notes where pid = $1', [a.id])).rows, [{ actor: b.id, kind: 'ask' }], '具名的有通知，匿名的沒有'); assert.equal((await d.call('moment', q)).data.asks[0].way, true); await arrive()
  v = await a.call('moment', q); assert.equal(v.data.wait, 2); const an = v.data.asks.find((x) => x.anon), nm = v.data.asks.find((x) => !x.anon); assert.equal(nm.by, b.id); assert.deepEqual(Object.keys(an).sort(), ['anon', 'day', 'id', 'text']); assert.ok(!J(v).includes(d.id)); assert.equal((await b.call('moment', q)).data.asks.length, 1, '還沒回答：只看得到自己問的')
  await a.call('ask_answer', nm.id, '去過', 'post'); await a.call('ask_answer', an.id, '迷路那次', 'back'); v = await b.call('moment', q); assert.deepEqual([v.data.n, v.data.asks.length], [1, 1]); v = await d.call('moment', q); assert.equal(v.data.asks.find((x) => x.mine).answer, '迷路那次'); assert.equal(v.data.asks.find((x) => !x.mine).by, b.id, '若葉也認識藍瀨')
  assert.equal((await d.call('moment_notes')).list[0].kind, 'answer'); assert.equal((await db.query('select 1 from public.warmth_link_moment_notes where pid = $1 and actor = $2', [a.id, d.id])).rowCount, 0)
  await a.call('moment_edit', q, J({ data: { anon: true, shut: true } })); await rest(); await fails(ask(b, '再問', false), 'LINK_BAD'); ok('問答：公開或只給提問的人；匿名提問連作者拿到的資料裡都沒有是誰')

  // ---------- 共同動態 ----------
  await rest(); await a.call('unblock', c.id).catch(() => {}); await pal(a, c); const ph = await file(b), own = await file(a)
  let jt = await a.call('joint_save', J({ text: '去了海邊', media: [own], people: [b.id, c.id, z.id], see: 'friends' })); assert.deepEqual(jt.people.map((x) => x.state), ['in', 'asked', 'asked'], '只能邀好友')
  await fails(z.call('joint', jt.id), 'LINK_NOT_FOUND'); await fails(a.call('joint_send', jt.id), 'LINK_BAD'); await fails(b.call('joint_part', jt.id, J({ text: 'x', media: [own], ok: true, rev: jt.rev })), 'LINK_GONE')
  await b.call('joint_part', jt.id, J({ text: '風很大', media: [ph] })); assert.equal((await a.call('joint', jt.id)).people.find((x) => x.id === b.id).text, '', '沒同意之前，寫到一半的別人看不到')
  await b.call('joint_part', jt.id, J({ see: 'picked', see_ids: [d.id], ok: true, rev: jt.rev })); assert.ok(!J(await a.call('joint', jt.id)).includes('picked'), '看不到別人設了誰'); await a.call('joint_save', J({ id: jt.id, text: '去了北海岸', media: [own], people: [b.id, c.id] }))
  assert.equal((await b.call('joint', jt.id)).mine, 'asked', '發起人改了內容，要重新同意'); await fails(b.call('joint_part', jt.id, J({ ok: true, rev: jt.rev })), 'LINK_BAD'); jt = await b.call('joint', jt.id); await b.call('joint_part', jt.id, J({ ok: true, rev: jt.rev })); await c.call('joint_part', jt.id, J({ text: '我寫到一半' }))
  await fails(a.call('joint_send', jt.id), 'LINK_BAD'); await fails(b.call('joint_send', jt.id, true), 'LINK_FORBIDDEN'); const m = await a.call('joint_send', jt.id, true); assert.deepEqual([m.type, m.co, m.data.parts.map((x) => x.by)], ['joint', [b.id], [a.id, b.id]]); assert.ok(!J(m).includes('我寫到一半') && !J(m).includes(c.id), '沒同意的人不會出現')
  assert.equal(await one('select count(*)::int v from public.warmth_link_joint_people where joint = $1', jt.id), 2)
  // 小安給好友看、藍瀨只給若葉看：取最嚴的
  assert.deepEqual([await sees(a, m.id), await sees(b, m.id), await sees(c, m.id), await sees(d, m.id), await sees(z, m.id)], [true, true, false, true, false]); assert.ok(!(await feed(c)).includes(m.id)); assert.ok((await feed(b)).includes(m.id) && (await feed(d)).includes(m.id)); assert.equal((await feed(d)).filter((x) => x === m.id).length, 1); assert.ok((await feed(d, null, b.id)).includes(m.id), '也在藍瀨的主頁')
  await b.call('joint_part', jt.id, J({ see: 'friends' })); assert.equal(await sees(c, m.id), false, 'Akira 不是藍瀨的好友'); await b.call('moment_allow', [], [d.id]); assert.equal(await sees(d, m.id), false, '藍瀨關掉若葉：馬上看不到'); await b.call('moment_allow', [d.id])
  await d.call('moment_like', m.id); assert.equal((await b.call('moment_notes')).list[0].kind, 'like', '每位作者都收到'); await fails(d.call('joint_leave', jt.id), 'LINK_NOT_FOUND')
  await fails(post(a, { type: 'joint', text: '假裝', data: { parts: [{ by: b.id }] } }), 'LINK_BAD'); await fails(a.call('moment_edit', m.id, J({ text: '偷改' })), 'LINK_BAD')
  await b.call('joint_leave', jt.id); const left = await d.call('moment', m.id); assert.deepEqual([left.co, left.data.parts.map((x) => x.by)], [[], [a.id]]); assert.ok(!(await feed(b, null, b.id)).includes(m.id)); assert.equal(await one("select body v from public.warmth_link_joint_people where pid = $1", b.id), ''); assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where media = $1', ph), 0); ok('共同動態：同意的是看到的那一版、最嚴的範圍、沒同意的人不出現、退出就真的刪掉')

  // ---------- 年度回顧 ----------
  const pic = await file(a); await a.call('yearbook_save', 2026, J({ title: '2026', look: 1, picks: [{ t: 'x' }] }), [pic]); assert.deepEqual((await a.call('yearbooks', 2026)).list[0].data.picks, [{ t: 'x' }]); assert.deepEqual((await b.call('yearbooks', 2026)).list, []); const y = await post(a, { type: 'year', text: '', data: { year: 2026, title: '慢慢來' }, media: [pic] }); assert.deepEqual(y.data, { year: 2026, title: '慢慢來' }); await a.call('yearbook_save', 2026, null); assert.deepEqual((await a.call('yearbooks')).list, []); ok('年度回顧只有本人讀得到，發成動態是另外一份')

  // ---------- 註銷、內部函式 ----------
  await rest(); await say(b, '註銷前的信'); await arrive(); const before = (await box(a)).list.length; await db.query('delete from auth.users where id = $1', [b.uid]); assert.equal((await box(a)).list.length, before, '投稿的人註銷了，信還在，收的人看不出來')
  const mine = "p.proname like 'warmth\\_link\\_%' and p.proname ~ '(ask|box|joint|vote|year|poll|rude|moments_more)'"
  assert.deepEqual((await db.query(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and ${mine} and (has_function_privilege('anon',p.oid,'execute') or (p.proname like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated',p.oid,'execute')))`)).rows, [])
  for (const t of ['moment_votes', 'boxes', 'asks', 'ask_blocks', 'joints', 'joint_people', 'yearbooks']) assert.equal(await one(`select (relrowsecurity and not has_table_privilege('authenticated', oid, 'select')) v from pg_class where relname = $1`, 'warmth_link_' + t), true, t)
  await db.query('select public.warmth_link__moments_more_sweep()'); await load(); assert.equal((await box(a)).list.length, before); ok('註銷不洩漏；內部函式與表格碰不到；重跑 migration 資料都在')
})

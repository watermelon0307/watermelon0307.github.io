// 一起學習的伺服器規則：測驗答案不外流、伺服器批改、成績只有出題的人和作答的人看得到、自習室到點的通知。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t), FILE = '20270422_warmth_link_mini_trips.sql'
await withRoomDatabase(null, async ({ db, person, session }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.put = (room, kind, item, opt = {}) => p.rpc('mini_put', { p_room: room, p_app: 'study', p_kind: kind, p_id: opt.id ?? id(), p_item: item, p_ver: opt.ver ?? null })
    p.sync = (room, since = 0) => p.rpc('mini', { p_room: room, p_app: 'study', p_since: since })
    p.one = async (room, item) => (await p.sync(room)).items.find((x) => x.id === item)
    p.mark = (item, kind, value) => p.rpc('mini_mark', { p_id: item, p_kind: kind, p_value: JSON.stringify(value) })
    p.hand = (room, answers, secs = 60) => p.rpc('study_hand', { p_room: room, p_answers: answers, p_secs: secs })
    p.tries = async (room, quiz = null) => (await p.rpc('study_tries', { p_room: room, p_quiz: quiz })).tries
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('藍瀨'), b = await join('阿落'), c = await join('Haru'), z = await join('路人')
  const ab = await friend(a, b); await friend(a, c); const group = (await a.call('group_create', 'N2 讀書會', [b.id, c.id])).room

  // ---------- 答案不外流 ----------
  const q = [
    { id: 'q1', t: 'pick', q: '「鍵」的讀音', o: ['かぎ', 'かき', 'がき'], a: [0], w: '鑰匙的意思' },
    { id: 'q2', t: 'pick', q: '哪些是動詞', o: ['走る', '机', '読む'], a: [2, 0] },
    { id: 'q3', t: 'yes', q: '「ている」可以表示狀態', a: true, w: '結果的存續' },
    { id: 'q4', t: 'fill', q: '「漢字」的平假名', a: ['かんじ', 'Kanji'] }
  ]
  const made = (await a.put(group, 'quiz', { title: 'N2 第一回', data: { q } })).item
  const leaks = (x) => /鑰匙的意思|結果的存續|"a":|"w":|vault|Kanji/.test(JSON.stringify(x))
  assert.equal(leaks(made), false, '連出題的人存完拿回來的也沒有答案（要另外拿）')
  assert.equal(made.data.q.length, 4); assert.equal(made.data.q[1].m, true, '不只一個答案要先說'); assert.equal(made.data.q[0].m, undefined)
  for (const p of [a, b, c]) assert.equal(leaks(await p.sync(group)), false)
  assert.equal(leaks(await b.rpc('mini_get', { p_ids: [made.id] })), false)
  assert.deepEqual((await b.rpc('study_key', { p_quiz: made.id })).key, {}, '還沒做的人拿不到答案')
  assert.deepEqual((await a.rpc('study_key', { p_quiz: made.id })).key.q2, { a: [2, 0] })
  await fails(z.rpc('study_key', { p_quiz: made.id }), 'LINK_FORBIDDEN'); await fails(z.hand(group, { [made.id]: { q1: [0] } }), 'LINK_FORBIDDEN'); await fails(z.tries(group), 'LINK_FORBIDDEN')
  if ((await run(`select to_regprocedure('public.warmth_link_mini_many(uuid,text,jsonb)') f`))[0].f) {   // 一次很多個的那條路（20270419）也要收起來
    const bulk = (await a.rpc('mini_many', { p_room: ab, p_app: 'study', p_ops: JSON.stringify([{ id: id(), kind: 'quiz', item: { title: '一次放的', data: { q } } }]) })); assert.equal(bulk.items.length, 1); assert.equal(leaks(bulk), false); assert.equal(leaks(await b.sync(ab)), false)
  }
  ok('答案和解釋存在伺服器：同步、讀單一個、存檔回傳都看不到；外人什麼都拿不到')

  // ---------- 出題的檢查、改題目 ----------
  const bad = [[{ id: 'x', t: 'pick', q: '題', o: ['一'], a: [0] }], [{ id: 'x', t: 'pick', q: '題', o: ['一', '二'], a: [2] }], [{ id: 'x', t: 'pick', q: '題', o: ['一', '二'], a: [0, 0] }], [{ id: 'x', t: 'pick', q: '題', o: ['一', '二'] }], [{ id: 'x', t: 'yes', q: '題', a: 'true' }],
    [{ id: 'x', t: 'fill', q: '題', a: [' 。'] }], [{ id: 'x', t: 'essay', q: '題', a: 'x' }], [{ id: 'X!', t: 'yes', q: '題', a: true }], [{ id: 'x', t: 'yes', q: '  ', a: true }], [{ id: 'x', t: 'yes', q: '題', a: true }, { id: 'x', t: 'yes', q: '題', a: true }], []]
  for (const list of bad) await fails(a.put(ab, 'quiz', { title: '壞的', data: { q: list } }), 'LINK_BAD')
  await fails(a.put(ab, 'quiz', { title: '沒有題目' }), 'LINK_BAD')
  await fails(a.put(ab, 'quiz', { title: '太多', data: { q: Array.from({ length: 101 }, (_, i) => ({ id: 'q' + i, t: 'yes', q: '題', a: true })) } }), 'LINK_LIMIT')
  await fails(b.put(group, 'quiz', { title: '改別人的' }, { id: made.id, ver: 1 }), 'LINK_FORBIDDEN')
  // 只改標題、只改其中一題：其他題的答案還在
  const e1 = (await a.put(group, 'quiz', { title: 'N2 第 1 回' }, { id: made.id, ver: 1 })).item
  const e2 = (await a.put(group, 'quiz', { data: { q: e1.data.q.map((x) => (x.id === 'q3' ? { ...x, a: false, w: '改過了' } : x)) } }, { id: made.id, ver: 2 })).item
  assert.equal(e2.ver, 3); assert.equal(leaks(e2), false)
  const key = (await a.rpc('study_key', { p_quiz: made.id })).key
  assert.deepEqual([key.q1, key.q3, key.q4], [{ a: [0], w: '鑰匙的意思' }, { a: false, w: '改過了' }, { a: ['かんじ', 'Kanji'] }])
  ok('題目格式有檢查；改標題、改一題時，其他題的答案不會不見')

  // ---------- 批改 ----------
  let r = await b.hand(group, { [made.id]: { q1: [0], q2: [0, 2], q3: false, q4: ' ｋａｎｊｉ。' } }, 95)
  assert.deepEqual([r.tries[0].good, r.tries[0].bad, r.tries[0].whole, r.tries[0].secs], [['q1', 'q2', 'q3', 'q4'], [], true, 95])
  assert.equal(r.keys[made.id].q1.w, '鑰匙的意思', '交卷之後看得到解釋')
  r = await c.hand(group, { [made.id]: { q1: [1], q2: [0], q3: null, q4: 'かんじ' } })
  assert.deepEqual([r.tries[0].good, r.tries[0].bad], [['q4'], ['q1', 'q2', 'q3']], '複選少選一個、沒寫的都算錯')
  assert.deepEqual((await b.rpc('study_key', { p_quiz: made.id })).key.q4, { a: ['かんじ', 'Kanji'] })
  await fails(b.hand(group, {}), 'LINK_BAD'); await fails(b.hand(group, { [made.id]: { nope: 1 } }), 'LINK_GONE'); await fails(b.hand(group, { [id()]: { q1: [0] } }), 'LINK_GONE'); await fails(b.hand(ab, { [made.id]: { q1: [0] } }), 'LINK_GONE')
  await fails(b.hand(group, { [made.id]: { q4: 'x'.repeat(1200) } }), 'LINK_TOO_BIG')
  // 題庫：從兩份各抽一題
  const second = (await c.put(group, 'quiz', { title: 'Haru 出的', data: { q: [{ id: 'h1', t: 'yes', q: '一', a: true }, { id: 'h2', t: 'yes', q: '二', a: false }] } })).item
  r = await b.hand(group, { [made.id]: { q1: [2] }, [second.id]: { h2: false } })
  assert.deepEqual(r.tries.map((x) => [x.quiz === made.id, x.whole, x.good.length, x.bad.length]).sort(), [[false, false, 1, 0], [true, false, 0, 1]])
  assert.deepEqual(Object.keys(r.keys[second.id]), ['h2']); assert.deepEqual(Object.keys((await b.rpc('study_key', { p_quiz: second.id })).key), ['h2'], '只給做過的那一題')
  ok('選擇、複選、是非、填空都由伺服器批改；全形、大小寫、空白、句尾標點不算錯；題庫可以混著抽')

  // ---------- 成績只有兩邊看得到 ----------
  assert.deepEqual((await a.tries(group)).map((x) => x.pid === b.id).sort(), [false, true, true], '出題的人看得到每個做的人')
  assert.deepEqual([...new Set((await b.tries(group)).map((x) => x.pid))], [b.id], '沒有出題的人只看得到自己的')
  assert.deepEqual([...new Set((await b.tries(group, made.id)).map((x) => x.pid))], [b.id])
  assert.equal((await c.tries(group, second.id)).length, 1, 'Haru 出的題目，看得到阿落那一次'); assert.equal((await c.tries(group, second.id))[0].answers.h2, false)
  assert.equal((await b.tries(group))[0].answers, undefined, '清單不帶答案')
  assert.equal(JSON.stringify((await c.sync(group)).items.find((x) => x.id === made.id)).includes(b.id), false, '群組裡其他人從題目上看不出誰做過')
  const since = (await a.sync(group)).rev; await b.hand(group, { [made.id]: { q1: [0] } })
  assert.deepEqual((await a.sync(group, since)).items.map((x) => x.id), [made.id], '有人交卷，出題的人那邊會收到「這份有變」')
  await a.call('block', b.id); assert.equal((await a.tries(group)).some((x) => x.pid === b.id), false, '封鎖的人的成績不再出現'); await a.call('unblock', b.id)
  for (let i = 0; i < 32; i++) await db.query('insert into warmth_study_tries(room_id,quiz,pid,good) values($1,$2,$3,$4)', [group, second.id, a.id, ['h1']])
  await a.hand(group, { [second.id]: { h1: true, h2: false } })
  assert.equal((await run('select count(*)::int n from warmth_study_tries where quiz=$1 and pid=$2', second.id, a.id))[0].n, 30, '一個人一份最多留 30 次')
  assert.equal((await db.query('select public.warmth_link__export_study($1) v', [c.id])).rows[0].v.length, 1)
  ok('成績：出題的人和作答的人看得到，群組裡其他人看不到；匯出只有自己的')

  // ---------- 自習室的通知 ----------
  await db.query(`create table public.warmth_push_subs(user_id uuid); create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null check (kind in ('message','call','reminder','nudge')), title text not null check (char_length(title) <= 60), body text not null check (char_length(body) <= 120), url text, tag text, due_at timestamptz not null, sent_at timestamptz, cancelled_at timestamptz)`)
  await db.query('insert into public.warmth_push_subs values ($1),($2),($3)', [a.uid, b.uid, c.uid])
  const queue = async () => (await run(`select p.nickname who, q.title, q.body, q.url, round(extract(epoch from q.due_at - now()) / 60) mins from public.warmth_push_queue q join public.warmth_link_profiles p on p.user_id = q.user_id where q.cancelled_at is null order by who, q.due_at`))
  const now = Date.now(), room = (await a.put(group, 'room', { title: '自習室', data: { f: 25, r: 5, l: 15, k: 2, t0: now - 10 * 60000 } })).item
  await a.mark(room.id, 'here', { until: now + 36e5 }); await b.mark(room.id, 'here', { until: now + 36e5 }); await c.mark(room.id, 'here', { until: now - 1000 })
  await a.rpc('study_bell', { p_item: room.id, p_who: 'all' })
  assert.deepEqual(await queue(), [['藍瀨'], ['阿落']].flatMap(([who]) => [{ who, title: '專注結束', body: '休息 5 分鐘', url: `/link/mini/${group}/study/${room.id}`, mins: '15' }, { who, title: '休息結束', body: '下一輪 25 分鐘', url: `/link/mini/${group}/study/${room.id}`, mins: '20' }]), '只通知在場的人')
  await b.rpc('study_bell', { p_item: room.id, p_who: 'off' })
  assert.deepEqual((await queue()).map((x) => x.who), ['藍瀨', '藍瀨'], '正看著畫面的人先不用通知')
  await b.rpc('study_bell', { p_item: room.id }); assert.equal((await queue()).length, 4)
  await a.put(group, 'room', { data: { t0: now - 40 * 60000 } }, { id: room.id, ver: 1 }); await a.rpc('study_bell', { p_item: room.id, p_who: 'all' })
  assert.deepEqual((await queue()).slice(0, 2).map((x) => [x.title, x.body, x.mins]), [['專注結束', '長休息 15 分鐘', '15'], ['休息結束', '下一輪 25 分鐘', '30']])
  await a.put(group, 'room', { data: { t0: null, hold: 40 * 60000 } }, { id: room.id, ver: 2 }); await a.rpc('study_bell', { p_item: room.id, p_who: 'all' })
  assert.deepEqual(await queue(), [], '暫停之後全部收回')
  await fails(z.rpc('study_bell', { p_item: room.id }), 'LINK_FORBIDDEN'); await fails(a.rpc('study_bell', { p_item: room.id, p_who: 'x' }), 'LINK_BAD')
  await db.query('delete from public.warmth_push_queue'); await b.hand(group, { [made.id]: { q1: [0], q2: [0, 2], q3: false, q4: 'かんじ' } })
  assert.deepEqual((await queue()).map((x) => [x.who, x.title, x.body]), [['藍瀨', '阿落', '做完了你出的題目']], '通知裡不寫分數')
  ok('自習室：到點通知在場的人，暫停、換時間會一起改；做完題目通知出題的人')

  // ---------- 絕交、註銷 ----------
  const bc = await friend(b, c), pair = (await b.put(bc, 'quiz', { title: '出給 Haru', data: { q: [{ id: 'p1', t: 'yes', q: '題', a: true }] } })).item; await c.hand(bc, { [pair.id]: { p1: true } })
  assert.equal((await c.put(bc, 'plan', { title: 'N2', data: { until: '2027-07-04' } })).item.title, 'N2')
  await b.call('unfriend', c.id)
  await fails(c.hand(bc, { [pair.id]: { p1: false } }), 'LINK_NOT_FRIEND'); assert.equal((await c.tries(bc)).length, 1, '不是好友之後還看得到以前的成績')
  await db.query('delete from warmth_link_profiles where id=$1', [c.id])
  assert.equal((await run('select count(*)::int n from warmth_study_tries where pid=$1 or quiz=$2', c.id, second.id))[0].n, 0, '註銷的人的成績和題目都清掉')
  ok('不是好友之後只能看；註銷會帶走自己的成績')

  const open_ = await run(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'warmth\\_link\\_\\_study%' and has_function_privilege('authenticated',p.oid,'execute')`)
  assert.deepEqual(open_, [])
  assert.deepEqual(await run(`select relname from pg_class where relname = 'warmth_study_tries' and (not relrowsecurity or has_table_privilege('authenticated',oid,'select'))`), [])
  ok('內部函式和資料表不能直接用')
})
await withRoomDatabase(FILE, async ({ load }) => { await load(); await load(); ok('同一個 migration 跑兩次也沒事') })

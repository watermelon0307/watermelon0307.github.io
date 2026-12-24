// 同好匹配與小遊戲的資料庫規則：陌生人看得到什麼、發啟事的額度、封鎖與保護、檢舉收起來；猜番與接龍由伺服器出題算分、聊天室的成績改不了。
// 只用本機的臨時 PostgreSQL，不連網。
import { strict as assert } from 'node:assert'
import { randomUUID as uuid } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
// 檢舉在 20270326，所以資料庫載入到那裡；自己的檔案再跑一次，確認可以重複執行
await withRoomDatabase('20270327_warmth_link_anon.sql', async ({ db, session }) => {
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default \'{}\')')
  await db.query(await readFile(new URL('../../supabase/migrations/20270322_warmth_link_match.sql', import.meta.url), 'utf8'))
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const run = async (sql, ...v) => (await db.query(sql, v)).rows
  const one = async (sql, ...v) => (await run(sql, ...v))[0]?.v
  // 人很多：大家共用一條連線，每次呼叫之前換成那個人的身分
  const door = await session({ uid: uuid() }); let line = Promise.resolve()
  const ask = (uid, sql, v) => (line = line.catch(() => {}).then(async () => { await door.c.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]); return (await door.c.query(sql, v)).rows[0].v }))
  let n = 0
  const join = async (name = '路人' + ++n) => {
    const uid = uuid(); await run('insert into auth.users(id, email) values ($1, $2)', uid, uid + '@test.invalid')
    const call = (fn, ...v) => ask(uid, `select public.warmth_link_${fn}(${v.map((_, i) => '$' + (i + 1)).join(', ')}) as v`, v)
    const rpc = (fn, args = {}) => { const k = Object.keys(args); return ask(uid, `select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] && typeof args[x] === 'object' && (!Array.isArray(args[x]) || x === 'p_tags') ? JSON.stringify(args[x]) : args[x]))) }
    return { ...(await call('hello', name)), uid, call, rpc }
  }
  const pal = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming.find((r) => r.from.id === x.id).id, true)).room }
  const enter = (p, tags, more = {}) => p.rpc('match_join', { p_tags: tags, ...more })
  const act = (p, id, action, more = {}) => p.rpc('match_act', { p_id: id, p_action: action, ...more })
  const names = (r) => r.hand.map((x) => x.name)
  // 額度和「剛找過」都歸零：等於過了一天
  const nextday = async (p) => { await run('delete from warmth_link_rate where user_id = $1', p.id); await run('update warmth_link_match set tried_at = null where user_id = $1', p.id) }
  const again = (p) => run('update warmth_link_match set tried_at = null where user_id = $1', p.id)

  // ---------- 加入 ----------
  const a = await join('藍瀨'), b = await join('北野'), c = await join('阿落'), kid = await join('小遙')
  await run('insert into public.warmth_caps values ($1, \'{"minor":true}\')', kid.uid)
  {
    const r = await a.rpc('match')
    assert.equal(r.joined, false); assert.equal(r.minor, false); assert.deepEqual(r.hand, []); assert.equal(r.me.name, '藍瀨')
    await fails(enter(a, []), 'LINK_BAD'); await fails(enter(a, Array.from({ length: 13 }, (_, i) => '興趣' + i)), 'LINK_BAD'); await fails(enter(a, [' ', '']), 'LINK_BAD')
    await fails(a.rpc('match_join', { p_tags: { label: 'x' } }), 'LINK_BAD')
    for (const t of ['看我的 https://a.example', '加賴 abcd', '電話 0912 345 678', 'IG @some_one', '來 example.com 找我', 'example.com找我', '我的LINE ID是 abc', '+886 912 345 678']) { await fails(enter(a, ['芙莉蓮'], { p_line: t }), 'LINK_SAFETY'); await fails(enter(a, ['芙莉蓮', t]), 'LINK_SAFETY') }
    for (const t of ['THE iDOLM@STER', '1990-2000 年代的動畫', 'Online Idol', '86 -不存在的戰區-']) assert.equal((await enter(a, [t], { p_line: '喜歡 ' + t })).joined, true, t); await a.rpc('match_leave')
    await fails(enter(a, ['傳裸照']), 'LINK_SAFETY')
    await fails(enter(kid, ['芙莉蓮']), 'LINK_PROTECTED')
    assert.deepEqual(await kid.rpc('match'), { minor: true, joined: false, hand: [] })
    assert.equal(await one('select count(*)::int as v from warmth_link_match'), 0)
    ok('預設不在裡面；興趣要 1 到 12 個，一句話不收連結和聯絡方式，保護中的帳號進不來')
  }
  {
    const r = await enter(a, ['葬送的芙莉蓮', { label: '蟲師', kind: 'work' }, { label: '費倫', kind: 'who' }, '底片', '葬送のフリーレン', ' 底片 '], { p_purposes: ['watch', 'hack', 'chat'], p_line: '  週末補番，\n不趕進度  ' })
    assert.equal(r.joined, true); assert.deepEqual(r.hand, [], '還沒有別人'); assert.deepEqual(r.me.purposes, ['watch', 'chat']); assert.equal(r.me.line, '週末補番， 不趕進度')
    assert.deepEqual(r.me.more.map((x) => [x.label, x.kind]), [['葬送的芙莉蓮', 'work'], ['蟲師', 'work'], ['費倫', 'who'], ['底片', 'topic']], '別名算同一個，重複的只留第一個')
    assert.equal(r.hellos, 5); assert.equal(r.next, null); assert.equal(r.held, null)
    ok('興趣自己分類；同一部的別名只算一個')
  }

  // ---------- 找到誰、看得到什麼 ----------
  await enter(b, ['Frieren', '底片', '咖啡'], { p_purposes: ['watch'], p_line: '慢慢看的人', p_look: 99 }); assert.equal((await b.rpc('match')).me.look, 0, '沒有的樣子就用第一種'); await enter(b, ['Frieren', '底片', '咖啡'], { p_purposes: ['watch'], p_line: '慢慢看的人', p_look: 9 })
  await enter(c, ['排球少年', '烏野'])
  {
    await again(a); const r = await a.rpc('match')
    assert.deepEqual(names(r), ['北野'], '沒有重疊的不會出現'); const card = r.hand[0]
    assert.deepEqual(card.same.map((x) => x.label), ['葬送的芙莉蓮', '底片'], '重疊用我自己寫的字，作品排前面'); assert.deepEqual(card.more.map((x) => x.label), ['咖啡'])
    assert.equal(card.line, '慢慢看的人'); assert.deepEqual(card.purposes, ['watch']); assert.equal(card.card, false); assert.equal(card.state, 'new'); assert.equal(card.look, 9)
    assert.deepEqual(Object.keys(card).sort(), ['avatar', 'card', 'id', 'line', 'look', 'more', 'name', 'purposes', 'same', 'state', 'until'])
    const all = JSON.stringify(r); const [p] = await run('select * from warmth_link_profiles where id = $1', b.id)
    for (const secret of [b.id, b.uid, p.handle, String(p.uid), p.code]) assert.ok(!all.includes(secret), '看得到不該看的：' + secret)
    // 預覽跟對方看到的是同一份
    const mine = (await b.rpc('match')).me; assert.equal(mine.line, card.line); assert.deepEqual(mine.purposes, card.purposes); assert.equal(mine.name, card.name)
    assert.deepEqual(mine.more.map((x) => x.label).sort(), ['Frieren', '咖啡', '底片'], '本人寫的全部，就是別人看得到的全部')
    ok('只出現有重疊的人；成為好友之前只有本人預覽過的內容，沒有編號、虹信號、UID、好友碼')
  }

  // ---------- 不會出現的人 ----------
  {
    const m = await join('主角'), who = {}
    for (const k of ['好友', '我封鎖', '封鎖我', '不收申請', '保護中', '很久沒來', '收起來的', '婉拒過我', '正常']) who[k] = await join(k)
    await pal(m, who['好友']); await m.call('block', who['我封鎖'].id).catch(async () => run('insert into warmth_link_blocks(user_id, blocked_id) values ($1, $2)', m.id, who['我封鎖'].id))
    await run('insert into warmth_link_blocks(user_id, blocked_id) values ($1, $2)', who['封鎖我'].id, m.id)
    await m.call('request', who['婉拒過我'].code); await who['婉拒過我'].call('respond', (await who['婉拒過我'].call('requests')).incoming[0].id, false)
    for (const k of Object.keys(who)) await enter(who[k], ['夏目友人帳', '同人誌即賣會'])
    await run('update warmth_link_profiles set requests_on = false where id = $1', who['不收申請'].id)
    await run('insert into public.warmth_caps values ($1, \'{"minor":true}\')', who['保護中'].uid)
    await run("update warmth_link_match set seen_at = now() - interval '31 days' where user_id = $1", who['很久沒來'].id)
    await run('update warmth_link_match set held_at = now() where user_id = $1', who['收起來的'].id)
    assert.deepEqual(names(await enter(m, ['Natsume Yuujinchou'])), ['正常'])
    // 正常的那位後來封鎖我：馬上從手上消失
    await run('insert into warmth_link_blocks(user_id, blocked_id) values ($1, $2)', who['正常'].id, m.id)
    assert.deepEqual(names(await m.rpc('match')), [])
    ok('好友、封鎖（兩邊）、婉拒過、不收申請、保護中、收起來的、三十天沒來的人都不會出現；之後才封鎖的也馬上消失')
  }

  // ---------- 排序和每天的額度 ----------
  {
    const m = await join('找人的'), many = []
    for (let i = 0; i < 12; i++) { const p = await join('大眾' + i); await enter(p, ['灌籃高手']); many.push(p) }
    const rare = await join('冷門的'); await enter(rare, ['手沖咖啡豆烘焙'])
    let r = await enter(m, ['灌籃高手', '手沖咖啡豆烘焙'])
    assert.equal(r.hand.length, 8, '一天最多八張'); assert.equal(r.hand[0].name, '冷門的', '同樣重疊一個，少見的排前面'); assert.ok(r.next, '說得出下一次什麼時候')
    const seen = new Set(names(r))
    await m.rpc('match_leave'); r = await enter(m, ['灌籃高手']); assert.equal(r.hand.length, 0, '退出再加入不會多發')
    for (let i = 0; i < 3; i++) { await again(m); r = await enter(m, ['灌籃高手', '手沖咖啡豆烘焙', '別的' + i]) } assert.equal(r.hand.length, 0, '一直改興趣也不會多發')
    await nextday(m); r = await m.rpc('match'); assert.equal(r.hand.length, 8)
    ok('少見的興趣算得比較重；一天八張，改興趣、退出再加入都查不出更多人（看過 ' + seen.size + ' 位）')
    // 沒決定的隔天收走，換還沒看過的先來
    const first = new Set(names(r)); await nextday(m); r = await m.rpc('match')
    assert.ok(names(r).slice(0, 5).every((x) => !first.has(x)), '還沒看過的排前面：' + names(r)); assert.equal(r.hand.length, 8)
    ok('隔天換新的一批，還沒看過的人先來')
  }
  {
    // 一個人一天最多被發到四十個人手上：共同點很少見的人不會被整個城市敲門
    const star = await join('大家都想找'), late = await join('第四十一位'); await enter(star, ['深夜的電車']); const eyes = []
    for (let i = 0; i < 40; i++) { const p = await join('看過的' + i); await enter(p, ['別的興趣' + i]); eyes.push(p) }
    await run('insert into warmth_link_match_hand(viewer, target) select v, $1 from unnest($2::uuid[]) v', star.id, eyes.map((p) => p.id))
    assert.deepEqual(names(await enter(late, ['深夜的電車'])), [], '今天已經發給四十個人')
    await run("update warmth_link_match_hand set at = now() - interval '25 hours' where target = $1 and viewer = $2", star.id, eyes[0].id); await again(late)
    assert.deepEqual(names(await late.rpc('match')), ['大家都想找'], '空出一個位子才輪到下一位')
    ok('一個人一天最多被發到四十個人手上')
  }
  {
    // 兩台裝置同時打開：額度還是八張，不會重複發
    const m = await join('兩支手機'); for (let i = 0; i < 14; i++) { const p = await join('候選' + i); await enter(p, ['玻璃珠汽水']) }
    await enter(m, ['先隨便填']); await again(m); await run("delete from warmth_link_match_tags where user_id = $1", m.id); await run("insert into warmth_link_match_tags(user_id, key, label, kind, pos) select $1, key, label, kind, 1 from warmth_link_match_tags where label = '玻璃珠汽水' limit 1", m.id)
    const one_ = await session({ uid: m.uid }), two = await session({ uid: m.uid }), call = (s) => s.c.query('select public.warmth_link_match() as v').then((r) => r.rows[0].v)
    const [p, q] = await Promise.all([call(one_), call(two)]); const all = await m.rpc('match')
    assert.equal(all.hand.length, 8); assert.equal(new Set(names(all)).size, 8); assert.ok(p.hand.length <= 8 && q.hand.length <= 8)
    assert.equal(await one("select count(*)::int as v from warmth_link_rate where user_id = $1 and what = 'matchdeal'", m.id), 8)
    await one_.c.end?.(); await two.c.end?.()
    ok('兩台裝置同時打開，一天還是八張')
  }

  // ---------- 跳過、不再看到、復原 ----------
  {
    const x = await join('甲'), y = await join('乙'), z = await join('丙')
    await enter(y, ['水族館巡禮']); await enter(z, ['水族館巡禮'])
    let r = await enter(x, ['水族館巡禮']); assert.deepEqual(names(r).sort(), ['丙', '乙'])
    const id = (k) => r.hand.find((h) => h.name === k).id, yid = id('乙'), zid = id('丙')
    assert.equal((await act(x, yid, 'skip')).state, 'skip'); assert.deepEqual(names(await x.rpc('match')), ['丙'])
    assert.equal((await act(x, yid, 'back')).state, 'new'); assert.equal((await x.rpc('match')).hand.length, 2)
    await act(x, yid, 'skip'); await nextday(x); assert.ok(!names(await x.rpc('match')).includes('乙'), '跳過的不會再發')
    await again(z); assert.ok(names(await z.rpc('match')).includes('甲'))
    r = await x.rpc('match'); await act(x, id('丙'), 'never'); assert.ok(!names(await z.rpc('match')).includes('甲'), '不再看到是兩邊都看不到'); await nextday(z); assert.ok(!names(await z.rpc('match')).includes('甲'))
    await x.rpc('match_leave'); await nextday(x); assert.deepEqual(names(await enter(x, ['水族館巡禮'])), [], '離開再加入，跳過的紀錄還在')
    assert.equal((await act(y, zid, 'skip')).state, 'gone', '別人手上的編號拿來沒有用'); await fails(act(y, uuid(), 'peek').then((v) => { if (v.state === 'gone') throw new Error('LINK_OK') }), 'LINK_OK')
    ok('跳過可以復原；不再看到是兩邊都看不到；離開再加入也不會又遇到')
  }

  // ---------- 打招呼 ----------
  {
    await nextday(a); const card = (await a.rpc('match')).hand.find((x) => x.name === '北野')
    await fails(act(a, card.id, 'hello'), 'LINK_BAD'); await fails(act(a, card.id, 'hello', { p_note: '傳裸照' }), 'LINK_SAFETY')
    assert.equal((await a.rpc('match')).hellos, 5, '沒送成的不算次數')
    assert.deepEqual(await act(a, card.id, 'hello', { p_note: '我也在看芙莉蓮，你看到哪裡了' }), { state: 'hello' })
    assert.equal((await act(a, card.id, 'hello', { p_note: '再一次' })).state, 'hello', '重送不會多一則')
    let r = await a.rpc('match'); assert.equal(r.hand[0].state, 'hello'); assert.equal(r.hellos, 4)
    const inc = (await b.call('requests')).incoming; assert.equal(inc.length, 1); assert.equal(inc[0].source.by, 'match'); assert.equal(inc[0].source.ref, '葬送的芙莉蓮'); assert.equal(inc[0].note, '我也在看芙莉蓮，你看到哪裡了')
    assert.equal(inc[0].from.handle, null, '收到的人也看不到虹信號'); assert.equal((await a.call('requests')).outgoing[0].to.handle, null)
    assert.equal((await a.rpc('lookup', { p_by: 'member', p_key: b.id })).person.handle, null, '點名片進去也一樣')
    assert.equal((await b.rpc('match')).hand.find((x) => x.name === '藍瀨').state, 'asked', '對方手上本來就有我那一張：說一聲已經打過招呼了')
    const { room } = await b.call('respond', inc[0].id, true); r = (await a.rpc('match')).hand.find((x) => x.name === '北野')
    assert.equal(r.state, 'friend'); assert.equal(r.person.id, b.id); assert.equal(r.room, room)
    assert.ok((await a.rpc('lookup', { p_by: 'member', p_key: b.id })).person.handle, '成為好友才看得到'); assert.equal(await one("select source ->> 'by' as v from warmth_link_friends where user_id = $1 and friend_id = $2", a.id, b.id), 'match')
    ok('打招呼是一般的好友申請，來源寫同好匹配；接受之前兩邊都看不到虹信號，接受之後才知道是誰')
  }
  {
    const m = await join('很熱情'), pool = []
    for (let i = 0; i < 6; i++) { const p = await join('朋友' + i); await enter(p, ['黏土景觀']); pool.push(p) }
    let r = await enter(m, ['黏土景觀']); await m.call('lookup', 'auto', pool[0].code)
    await run('update warmth_link_profiles set ask = $2 where id = $1', pool[1].id, JSON.stringify({ q: '最喜歡的一集' }))
    const card = (i) => r.hand.find((x) => x.name === '朋友' + i).id
    const q = await act(m, card(1), 'hello', { p_note: '你好' }); assert.equal(q.state, 'ask'); assert.equal(q.question, '最喜歡的一集'); assert.equal((await m.rpc('match')).hellos, 5, '問題還沒答不算')
    assert.equal((await act(m, card(1), 'hello', { p_note: '你好', p_answer: '第十集' })).state, 'hello')
    for (const i of [0, 2, 3, 4]) assert.equal((await act(m, card(i), 'hello', { p_note: '你好' })).state, 'hello')
    await fails(act(m, card(5), 'hello', { p_note: '你好' }), 'LINK_RATE'); assert.equal((await pool[5].call('requests')).incoming.length, 0, '超過次數，申請也不會送出去')
    // 對方一天收太多
    const star = await join('熱門'); await enter(star, ['少見的共同點']); for (let i = 0; i < 8; i++) await run("insert into warmth_link_requests(from_id, to_id, note, source) values ($1, $2, '', '{\"by\":\"match\"}')", pool[i % 6].id, star.id).catch(() => {})
    const have = await one("select count(*)::int as v from warmth_link_requests where to_id = $1", star.id), fan = await join('粉絲'), f = await enter(fan, ['少見的共同點'])
    for (let i = have; i < 8; i++) { const p = await join(); await run("insert into warmth_link_requests(from_id, to_id, note, source) values ($1, $2, '', '{\"by\":\"match\"}')", p.id, star.id) }
    assert.equal((await act(fan, f.hand[0].id, 'hello', { p_note: '你好' })).state, 'full'); assert.equal((await fan.rpc('match')).hand[0].state, 'new')
    // 直接通過的人
    const open = await join('直接通過'); await open.rpc('privacy', { p_options: { auto: true } }); await enter(open, ['凌晨四點的便利商店']); const g = await join('來打招呼'), h = await enter(g, ['凌晨四點的便利商店'])
    const s = await act(g, h.hand[0].id, 'hello', { p_note: '你好' }); assert.equal(s.state, 'friend'); assert.ok(s.room)
    ok('一天五次；對方的驗證問題、直接通過照原本的規則；對方今天收滿八則就先不打擾')
  }

  // ---------- 名片 ----------
  {
    const x = await join('有名片'), y = await join('看名片'), card = uuid(), secret = uuid()
    await x.rpc('card_save', { p_id: card, p_data: { purpose: 'watch', title: '小野', line: '只看完結的', template: 'obi', ink: 'red', who: 'friends', fields: [{ k: 'text', l: '想補', v: '蟲師' }, { k: 'link', l: '作品', v: { t: '', u: 'https://example.com/me' } }] } })
    await x.rpc('card_save', { p_id: secret, p_data: { purpose: 'game', title: '只有我', template: 'slip', ink: 'red', who: 'me' } })
    await fails(enter(x, ['天文台'], { p_card: secret }), 'LINK_BAD'); await fails(enter(y, ['天文台'], { p_card: card }), 'LINK_BAD')
    const mine = await enter(x, ['天文台'], { p_card: card }); assert.equal(mine.me.card, true); assert.equal(mine.me.picked, card)
    const r = await enter(y, ['天文台']), got = await y.rpc('match_card', { p_id: r.hand[0].id }); assert.equal(r.hand[0].card, true); assert.equal(got.title, '小野')
    for (const k of ['id', 'code', 'mine', 'who', 'tags', 'people', 'user', 'owner', 'user_id']) assert.equal(got[k], undefined, k)
    assert.deepEqual(got.fields.map((f) => f.k), ['text'], '連結不給'); assert.ok(!JSON.stringify(got).includes(x.id) && !JSON.stringify(got).includes(card))
    assert.deepEqual(await x.rpc('match_card'), got, '預覽跟對方看到的一樣'); assert.deepEqual(await x.rpc('match_card', { p_card: card }), got)
    await fails(a.rpc('match_card', { p_id: r.hand[0].id }), 'LINK_NOT_FOUND'); await fails(y.rpc('match_card', { p_card: card }), 'LINK_NOT_FOUND')
    await x.rpc('card_save', { p_id: card, p_data: { who: 'me' } }); assert.equal((await y.rpc('match')).hand[0].card, false); await fails(y.rpc('match_card', { p_id: r.hand[0].id }), 'LINK_NOT_FOUND')
    ok('附的名片拿掉編號、代碼和連結，預覽跟對方看到的一樣；收回之後打不開')
  }

  // ---------- 離開、檢舉 ----------
  {
    const x = await join('要離開'), y = await join('看的人'); await enter(x, ['老屋改造']); assert.equal((await enter(y, ['老屋改造'])).hand.length, 1)
    await x.rpc('match_leave'); assert.deepEqual((await y.rpc('match')).hand, []); assert.equal((await x.rpc('match')).joined, false); assert.equal(await one('select count(*)::int as v from warmth_link_match where user_id = $1', x.id), 0)
    ok('離開之後馬上從別人手上消失，資料也刪掉')
    const bad = await join('亂寫的'), eyes = []; await enter(bad, ['被檢舉的共同點'], { p_line: '怪怪的話' })
    for (let i = 0; i < 4; i++) { const p = await join('檢舉人' + i); eyes.push([p, (await enter(p, ['被檢舉的共同點'])).hand.find((h) => h.name === '亂寫的').id]) }
    await fails(eyes[0][0].rpc('report_item', { p_kind: 'match', p_ref: eyes[1][1], p_reason: '騷擾' }), 'LINK_NOT_FOUND')
    for (let i = 0; i < 2; i++) await eyes[i][0].rpc('report_item', { p_kind: 'match', p_ref: eyes[i][1], p_reason: '騷擾' })
    assert.ok(!names(await eyes[0][0].rpc('match')).includes('亂寫的'), '檢舉過的人自己先看不到'); assert.ok(names(await eyes[3][0].rpc('match')).includes('亂寫的'))
    const [rep] = await run('select target, ref, evidence from warmth_link_reports where reporter = $1', eyes[0][0].id); assert.equal(rep.target, bad.id); assert.equal(rep.ref, bad.id); assert.equal(rep.evidence.line, '怪怪的話')
    await eyes[2][0].rpc('report_item', { p_kind: 'match', p_ref: eyes[2][1], p_reason: '騷擾' }); assert.ok(!names(await eyes[3][0].rpc('match')).includes('亂寫的'), '三個人檢舉就先收起來')
    const r = await bad.rpc('match'); assert.ok(r.held); assert.deepEqual(r.hand, [])
    await fails(enter(bad, ['被檢舉的共同點']), 'LINK_FORBIDDEN'); await bad.rpc('match_leave'); await fails(enter(bad, ['被檢舉的共同點']), 'LINK_FORBIDDEN')
    await run("update warmth_link_match set held_at = now() - interval '8 days' where user_id = $1", bad.id); assert.equal((await enter(bad, ['改好了'])).held, null)
    ok('檢舉過的人不再出現；三個人檢舉就收起來七天，退出再加入躲不掉')
  }

  // ---------- 建議、和好友的重合 ----------
  {
    const x = await join('列坑單'), y = await join('好朋友'), z = await join('不給看'); await pal(x, y); await pal(x, z)
    const put = (p, title, more = {}) => p.call('works_put', JSON.stringify([{ id: uuid(), title, kind: 'anime', state: 'done', ...more }]))
    await put(x, '葬送的芙莉蓮', { state: 'doing', tags: ['旅途'], roles: [{ name: '費倫' }], creator: '山田鐘人' }); await put(x, '蟲師', { rating: 10, tags: ['旅途', '單元劇'] }); await put(x, '不能說的', { private: true })
    await put(y, 'Frieren', { alt: '葬送的芙莉蓮', tags: ['旅途'], roles: [{ name: '費倫' }], creator: '山田鐘人' }); await put(y, '不能說的'); await put(z, '蟲師')
    const i = await x.rpc('match_ideas'); assert.deepEqual(i.works, ['葬送的芙莉蓮', '蟲師']); assert.deepEqual(i.who, ['費倫']); assert.deepEqual(i.topics, ['旅途', '單元劇'])
    await z.rpc('library_set', { p_set: { who: 'me' } })
    const f = await x.rpc('match_friends'); assert.equal(f.pals, 2); assert.equal(f.people[0].id, y.id); assert.equal(f.people[0].n, 1); assert.deepEqual(f.people[0].titles, ['葬送的芙莉蓮'])
    const w = await x.rpc('match_with', { p_friend: y.id }); assert.equal(w.both, 1); assert.equal(w.works[0].title, '葬送的芙莉蓮'); assert.deepEqual(w.tags.map((t) => t.t), ['旅途']); assert.deepEqual(w.who, ['費倫']); assert.deepEqual(w.makers, ['山田鐘人']); assert.equal(w.person.id, y.id)
    assert.ok(!JSON.stringify(w).includes('不能說的'), '「只有自己」的不算')
    await fails(x.rpc('match_with', { p_friend: a.id }), 'LINK_FORBIDDEN')
    ok('建議不含「只有自己」的；和好友的重合只給好友看，標籤、角色、作者都算')
  }

  // ---------- 清掃 ----------
  {
    const x = await join(), y = await join(); await enter(x, ['被清掉的共同點']); const r = await enter(y, ['被清掉的共同點']); assert.equal(r.hand.length, 1)
    await run("update warmth_link_match_hand set at = now() - interval '49 hours' where viewer = $1", y.id); assert.deepEqual((await y.rpc('match')).hand, [], '四十八小時就過期'); assert.equal((await act(y, r.hand[0].id, 'hello', { p_note: '你好' })).state, 'gone')
    await run("update warmth_link_match_hand set at = now() - interval '4 days' where viewer = $1", y.id); await run('select public.warmth_link__match_sweep()'); assert.equal(await one('select count(*)::int as v from warmth_link_match_hand where viewer = $1', y.id), 0)
    ok('啟事四十八小時過期，之後由每天的整理收走')
  }

  // ==================== 小遊戲 ====================
  const start = (p, game, opts = {}, round = null, id = uuid()) => p.rpc('arcade_start', { p_id: id, p_game: game, p_opts: opts, p_round: round })
  const step = (p, r, what, data = {}) => p.rpc('arcade_step', { p_id: r.id, p_ver: r.ver, p_act: what, p_data: data })
  const answers = (id) => one("select jsonb_agg(w.name order by q.o) as v from warmth_link_arcade_runs r, jsonb_array_elements(r.asks) with ordinality q(e, o) join warmth_link_arcade_works w on w.id = (q.e ->> 'w')::int where r.id = $1", id)
  {
    assert.ok(await one('select count(*)::int as v from warmth_link_arcade_works') >= 300); const t = await a.rpc('arcade_titles'); assert.ok(t.list.length >= 300); assert.equal((await a.rpc('arcade_titles', { p_v: t.v })).list, undefined)
    assert.ok(t.list.every((x) => x.every((y) => y && typeof y === 'string')))
    let r = await start(a, 'guess', { lv: 1 }); const all = await answers(r.id); assert.equal(all.length, 10); assert.equal(new Set(all).size, 10); assert.equal(r.n, 1); assert.equal(r.now.clues.length, 1); assert.equal(r.now.worth, 10)
    assert.ok(!all.some((x) => JSON.stringify(r).includes(x)), '答案不在手機拿到的東西裡'); assert.equal((await start(a, 'guess', { lv: 1 }, null, r.id)).id, r.id, '同一個編號再開是同一局'); await fails(start(b, 'guess', {}, null, r.id), 'LINK_BAD')
    const old = r; r = await step(a, r, 'clue'); assert.equal(r.now.clues.length, 2); assert.equal(r.now.worth, 8); assert.equal((await step(a, old, 'clue')).now.clues.length, 2, '重送不會多翻一條')
    const wrong = t.list.find((x) => !all.includes(x[0]))[0]; r = await step(a, r, 'guess', { t: wrong }); assert.deepEqual(r.now.wrong, [wrong]); assert.equal(r.now.clues.length, 3, '猜錯翻下一條')
    assert.equal((await step(a, r, 'guess', { t: wrong })).why, 'again'); assert.equal((await step(a, r, 'guess', { t: '這部不存在的作品' })).why, 'none')
    r = await step(a, r, 'guess', { t: t.list.find((x) => x[0] === all[0]).at(-1) }); assert.equal(r.n, 2); assert.equal(r.score, 6, '用別名也算對，第三條線索六分'); assert.equal(r.list[0].name, all[0]); assert.equal(r.list[1].name, undefined)
    r = await step(a, r, 'pass'); assert.equal(r.list[1].s, 'miss')
    for (let i = 2; i < 10; i++) r = await step(a, r, 'guess', { t: all[i] })
    assert.equal(r.state, 'done'); assert.equal(r.score, 6 + 80); assert.equal(r.title, '猜番 86 分'); assert.deepEqual(r.data.p, [6, 0, 10, 10, 10, 10, 10, 10, 10, 10]); assert.deepEqual(r.data.q, all); assert.equal(r.sub, '入門的十卷，猜中 9 部')
    assert.equal((await step(a, r, 'pass')).score, 86, '玩完就不會再變'); const home = await a.rpc('arcade'); assert.equal(home.best.guess.score, 86); assert.equal(home.last.guess.id, r.id)
    let q = await start(a, 'guess', { lv: 1 }); for (let i = 0; i < 6; i++) q = await step(a, q, 'clue').catch(async (e) => { assert.ok(i === 5 && e.message.startsWith('LINK_BAD')); return q }); assert.equal(q.now.clues.length, 6); assert.ok((await answers(q.id)).filter((x) => all.includes(x)).length < 5, '上一局出過的盡量不再出')
    const w = await step(a, q, 'guess', { t: (await run('select name from warmth_link_arcade_works where name <> $1 limit 1', (await answers(q.id))[0]))[0].name }); assert.equal(w.list[0].s, 'miss', '六條都翻完還猜錯就過')
    await fails(step(b, q, 'clue'), 'LINK_GONE'); await fails(start(a, 'bingo'), 'LINK_BAD')
    ok('猜番：答案只在伺服器，重送不會多算，別名算對，猜錯翻下一條')
  }
  {
    let r = await start(a, 'order'); assert.equal(r.line.length, 1); assert.equal(r.left, 15); assert.equal(r.next.year, undefined); const deck = await one("select asks -> 'deck' as v from warmth_link_arcade_runs where id = $1", r.id); assert.equal(deck.length, 16)
    const year = new Map((await run('select id, year, sure from warmth_link_arcade_works')).map((w) => [w.id, w])); assert.ok(deck.every((x) => year.get(x).sure), '年份講不準的不拿來排'); assert.ok(!JSON.stringify(r.next).includes('year'), '下一張只有名字和類型，沒有年份'); assert.equal(r.deck, undefined)
    const right = (z, at) => { let i = 0; while (i < z.line.length && z.line[i].year < year.get(deck[at]).year) i++; return i }
    r = await step(a, r, 'place', { i: right(r, 1) }); assert.equal(r.score, 1); assert.equal(r.last.ok, true); assert.equal(r.line.length, 2)
    await fails(step(a, r, 'place', { i: 9 }), 'LINK_BAD'); await fails(step(a, r, 'place'), 'LINK_BAD')
    r = await start(a, 'order', {}, null, r.id); while (r.state === 'on') { const at = 16 - r.left; const good = right(r, at), y = year.get(deck[at]).year, ok_ = (i) => (i === 0 || r.line[i - 1].year <= y) && (i === r.line.length || r.line[i].year >= y); let i = 0; while (i <= r.line.length && ok_(i)) i++; r = await step(a, r, 'place', { i: i <= r.line.length ? i : good }) }
    assert.equal(r.state, 'done'); assert.ok(r.data.bad.length <= 3); assert.deepEqual(r.data.y, [...r.data.y].sort((x, y) => x - y), '放錯的會移到對的位置，最後一定照年份排好')
    let full = await start(b, 'order'); const dk = await one("select asks -> 'deck' as v from warmth_link_arcade_runs where id = $1", full.id); while (full.state === 'on') { const y = year.get(dk[16 - full.left]).year; let i = 0; while (i < full.line.length && full.line[i].year < y) i++; full = await step(b, full, 'place', { i }) }
    assert.equal(full.score, 15); assert.equal(full.sub, '一張都沒放錯')
    ok('年份接龍：同一年放哪邊都對，放錯三張結束，最後照年份排好')
  }
  // ---------- 今天的題目、排行 ----------
  {
    const x = await join('排行一'), y = await join('排行二'), z = await join('陌生人'); await pal(x, y)
    let r = await start(x, 'guess', { day: true }), s = await start(y, 'guess', { day: true }); assert.deepEqual(await answers(r.id), await answers(s.id), '每個人今天的題目一樣'); assert.equal((await start(x, 'guess', { day: true })).id, r.id, '一天一次')
    const levels = await one("select jsonb_agg(w.lv order by q.o) as v from warmth_link_arcade_runs r, jsonb_array_elements(r.asks) with ordinality q(e, o) join warmth_link_arcade_works w on w.id = (q.e ->> 'w')::int where r.id = $1", r.id); assert.deepEqual(levels, [1, 1, 1, 1, 2, 2, 2, 2, 3, 3])
    const all = await answers(r.id); for (const t of all) r = await step(x, r, 'guess', { t }); assert.equal(r.score, 100)
    let b1 = await y.rpc('arcade_board', { p_game: 'guess' }); assert.deepEqual(b1.people.map((p) => [p.nickname, p.today]), [['排行一', 100]]); assert.equal((await z.rpc('arcade_board', { p_game: 'guess' })).people.length, 0, '不是好友看不到')
    await x.rpc('arcade_set', { p_board: false }); assert.equal((await y.rpc('arcade_board', { p_game: 'guess' })).people.length, 0); b1 = await x.rpc('arcade_board', { p_game: 'guess' }); assert.equal(b1.on, false); assert.equal(b1.people.length, 1, '自己還是看得到自己的')
    // 傳出去的成績：沒傳過的打不開；今天還沒玩的人先看不到答案
    await fails(y.rpc('arcade_run', { p_id: r.id }), 'LINK_NOT_FOUND'); const card = await one('select public.warmth_link__card_score($1, null, $2) as v', x.id, JSON.stringify({ id: r.id })); assert.equal(card.title, '猜番 100 分'); assert.equal(card.game, 'guess')
    let see = await y.rpc('arcade_run', { p_id: r.id }); assert.equal(see.hush, true); assert.equal(see.data.q, undefined); assert.equal(see.mine, false); assert.ok(!all.some((t) => JSON.stringify(see).includes(t)))
    for (let i = 0; i < 10; i++) s = await step(y, s, 'pass'); see = await y.rpc('arcade_run', { p_id: r.id }); assert.equal(see.hush, false); assert.deepEqual(see.data.q, all)
    await run('insert into warmth_link_blocks(user_id, blocked_id) values ($1, $2)', x.id, z.id); await fails(z.rpc('arcade_run', { p_id: r.id }), 'LINK_NOT_FOUND')
    await assert.rejects(one('select public.warmth_link__card_score($1, null, $2) as v', y.id, JSON.stringify({ id: r.id })), /LINK_NOT_FOUND/); await x.rpc('arcade_drop', { p_id: r.id }); await fails(y.rpc('arcade_run', { p_id: r.id }), 'LINK_NOT_FOUND')
    ok('今天的題目每個人一樣、一天一次；排行只有好友，關掉就不在上面；傳出去的才打得開，還沒玩的人先看不到答案')
  }
  // ---------- 賓果、成分鑑定、百題問答 ----------
  {
    const save = (p, game, data, round = null, id = uuid()) => p.rpc('arcade_save', { p_id: id, p_game: game, p_data: data, p_round: round })
    let r = await save(a, 'bingo', { board: 'anime', marks: '1111100000000000000000000', score: 999, title: '假的' }); assert.equal(r.score, 1); assert.equal(r.title, '追番人賓果'); assert.equal(r.data.marks[12], '1', '中間那格送的')
    assert.equal((await save(a, 'bingo', { board: 'anime', marks: '1000001000001000001000001' })).score, 1); assert.equal((await save(a, 'bingo', { board: 'expo', marks: '1'.repeat(25) })).score, 12)
    const own = Array.from({ length: 24 }, (_, i) => '格子' + i); r = await save(a, 'bingo', { board: 'mine', title: '我們班的', own, marks: '0'.repeat(25) }); assert.equal(r.data.board, 'own'); assert.equal(r.sub, '蓋了 0 格，還沒連成線')
    await fails(save(a, 'bingo', { board: 'own', own: own.slice(1), marks: '0'.repeat(25) }), 'LINK_BAD'); await fails(save(a, 'bingo', { board: 'own', own: [...own.slice(1), '傳裸照'], marks: '0'.repeat(25) }), 'LINK_SAFETY'); await fails(save(a, 'bingo', { board: 'anime', marks: '1' }), 'LINK_BAD')
    r = await save(a, 'taste', { a: '012301230123', name: '別人的名字', sub: '主成分是追番' }); assert.equal(r.title, '成分鑑定書'); assert.equal(r.data.name, '藍瀨', '標示上只能是自己的名字'); assert.equal(r.data.w.n, 0); await fails(save(a, 'taste', { a: '0123' }), 'LINK_BAD')
    r = await save(a, 'hundred', { ch: 2, a: { 11: ' 半夜一點 ', 12: '', 99: '不是這一章的', x: '壞的' } }); assert.deepEqual(r.data.a, { 11: '半夜一點' }); assert.equal(r.score, 1); assert.equal(r.sub, '第二章 作息，答了 1 題'); await fails(save(a, 'hundred', { ch: 11, a: { 1: 'x' } }), 'LINK_BAD'); await fails(save(a, 'hundred', { ch: 1, a: {} }), 'LINK_BAD')
    const past = await a.rpc('arcade_past', { p_game: 'bingo' }); assert.equal(past.runs.length, 4); assert.equal(past.more, false); assert.equal((await a.rpc('arcade_drop', { p_id: past.runs[0].id })).gone, true); assert.equal((await a.rpc('arcade_past', { p_game: 'bingo' })).runs.length, 3)
    ok('賓果的連線由伺服器數；自己做的卡要填滿；百題只收這一章的題目')
  }
  // ---------- 聊天室 ----------
  {
    const room = await pal(a, c), put = (p, kind, id, parent, data) => p.rpc('mini_put', { p_room: room, p_id: id, p_app: 'arcade', p_kind: kind, p_item: { parent, data } }), get = async (p) => (await p.rpc('mini', { p_room: room, p_app: 'arcade' })).items
    const round = uuid(); await put(a, 'round', round, null, { game: 'guess', lv: 1 }); let x = await start(a, 'guess', {}, round), y = await start(c, 'guess', {}, round); assert.deepEqual(await answers(x.id), await answers(y.id), '同一局同樣的題目'); assert.equal((await start(a, 'guess', {}, round)).id, x.id)
    await fails(start(b, 'guess', {}, round), 'LINK_GONE'); await fails(start(a, 'order', {}, round), 'LINK_BAD'); await fails(put(a, 'score', x.id, round, { score: 100 }), 'LINK_BAD'); await fails(put(a, 'score', uuid(), round, { score: 100 }), 'LINK_BAD')
    for (const t of await answers(x.id)) x = await step(a, x, 'guess', { t }); for (let i = 0; i < 10; i++) y = await step(c, y, 'pass')
    await fails(put(c, 'score', x.id, round, {}), 'LINK_BAD'); await put(a, 'score', x.id, round, { score: 1, title: '假的' })
    let theirs = (await get(c)).find((i) => i.id === x.id); assert.ok(theirs, '看得到有人交了'); assert.ok(!JSON.stringify(theirs).includes('猜番 100 分') && theirs.data?.score === undefined, '自己還沒交，看不到別人的成績')
    let peek = await c.rpc('arcade_run', { p_id: x.id }).catch((e) => e.message); assert.ok(String(peek).startsWith('LINK_NOT_FOUND'), '沒傳出去的，用編號也打不開')
    await put(c, 'score', y.id, round, {}); theirs = (await get(c)).find((i) => i.id === x.id); assert.equal(theirs.title, '猜番 100 分'); assert.equal(theirs.data.score, 100); assert.deepEqual(theirs.data.p, Array(10).fill(10))
    const mine = (await get(a)).find((i) => i.id === x.id); await a.rpc('mini_put', { p_room: room, p_id: x.id, p_app: 'arcade', p_kind: 'score', p_item: { title: '改過的', data: { score: 999 } }, p_ver: mine.ver }); assert.equal((await get(c)).find((i) => i.id === x.id).data.score, 100, '改不了')
    // 賓果：大家用開局的那張卡
    const own = Array.from({ length: 24 }, (_, i) => '我們的' + i), b2 = uuid(); await put(a, 'round', b2, null, { game: 'bingo', board: 'own', title: '社團', own }); const card = await c.rpc('arcade_save', { p_id: uuid(), p_game: 'bingo', p_data: { board: 'anime', marks: '1'.repeat(25) }, p_round: b2 }); assert.deepEqual(card.data.own, own); assert.equal(card.score, 12); await put(c, 'score', card.id, b2, {})
    // 存了沒交成就再改：用後來那一份；交了收回來也可以改過再交，交出去的時候再送一次還是同一份
    const hand = (marks, id = uuid()) => a.rpc('arcade_save', { p_id: id, p_game: 'bingo', p_data: { marks }, p_round: b2 }), one = await hand('1' + '0'.repeat(24)), two = await hand('11' + '0'.repeat(23)); assert.notEqual(two.id, one.id); assert.equal(two.data.marks, '11' + '0'.repeat(10) + '1' + '0'.repeat(12)); await fails(put(a, 'score', one.id, b2, {}), 'LINK_BAD'); await put(a, 'score', two.id, b2, {})
    assert.equal((await hand('1'.repeat(25))).id, two.id, '交了就不能偷改'); await a.rpc('mini_drop', { p_id: two.id }); assert.ok(!(await get(a)).find((i) => i.id === card.id).data.marks, '收回自己的，就又看不到別人的'); const three = await hand('1'.repeat(25)); assert.notEqual(three.id, two.id); await put(a, 'score', three.id, b2, {}); assert.deepEqual((await get(c)).filter((i) => i.parent === b2).map((i) => i.id).sort(), [card.id, three.id].sort())
    ok('聊天室：同一局題目一樣，成績由伺服器填、改不了，自己交了才看得到別人的')
  }
  // ---------- 亂塞 ----------
  {
    // 看的是內容，不是次數：把次數限制換成什麼都不做
    await run("create or replace function public.warmth_link__hit(p_me uuid, p_what text, p_max integer, p_span interval, p_msg text) returns void language sql as 'select null::void'")
    const odd = [null, 'null', '0', '"x"', '[]', '{}', '[null]', '[[]]', '[{"label":{"a":1}}]', '[{"label":"\\u202e\\u200b"}]', '[{"label":"a","kind":{}}]', JSON.stringify([{ label: 'x'.repeat(9e5) }]), '{"lv":-5}', '{"lv":99999999999999999999}', '{"lv":"a"}', '{"day":[]}', '{"name":{}}',
      '{"at":99999999999}', '{"pos":-1}', '{"slot":"a"}', '{"board":{},"marks":null}', '{"board":"own","marks":"0000000000000000000000000","own":[1]}', '{"a":{"1":null}}', '{"a":{"99999999999":"x"}}', '{"ch":99}', '{"ch":"x","a":[1]}']
    let calls = 0; const go = (fn, args) => a.rpc(fn, args).then(() => calls++, (e) => { calls++; assert.match(e.message, /^LINK_[A-Z_]+: /, fn + ' ' + JSON.stringify(args).slice(0, 160)) })
    for (const j of odd) {
      await go('match_join', { p_tags: j }); for (const g of ['guess', 'order', 'bingo', 'taste', 'hundred', null]) { await go('arcade_start', { p_id: uuid(), p_game: g, p_opts: j }); await go('arcade_save', { p_id: uuid(), p_game: g, p_data: j }) }
      for (const [g, act] of [['guess', 'guess'], ['guess', 'clue'], ['order', 'place'], ['order', null]]) { const id = uuid(); await a.rpc('arcade_start', { p_id: id, p_game: g }); await go('arcade_step', { p_id: id, p_ver: 0, p_act: act, p_data: j }) }
    }
    for (const u of [null, uuid(), a.id, b.id]) { for (const k of ['hello', 'skip', 'never', 'back', null, 'x']) await go('match_act', { p_id: u, p_action: k, p_note: '嗨' }); await go('match_card', { p_card: u }); await go('match_with', { p_friend: u }); await go('arcade_run', { p_id: u }); await go('arcade_drop', { p_id: u }); await go('arcade_save', { p_id: u, p_game: 'taste', p_data: '{}', p_round: u }) }
    for (const t of [null, '', '%', '\u202e', '🍉'.repeat(99)]) { await go('match_join', { p_tags: ['芙莉蓮'], p_line: t, p_purposes: [t], p_look: -1 }); await go('arcade_titles', { p_v: t }); await go('arcade_past', { p_game: t }); await go('arcade_board', { p_game: t }) }
    ok('奇怪的資料塞進每一支函式，只會得到看得懂的錯誤（' + calls + ' 次）')
  }
  // ---------- 直接碰資料表 ----------
  {
    const s = await session(a); for (const t of ['match', 'match_tags', 'match_hand', 'match_pass', 'arcade_works', 'arcade_runs', 'arcade_best', 'arcade_sets']) await assert.rejects(s.c.query('select * from public.warmth_link_' + t), /permission denied/)
    await assert.rejects(s.c.query("select public.warmth_link__arcade_find('芙莉蓮')"), /permission denied/); await assert.rejects(s.c.query('select public.warmth_link__match_deal($1)', [a.id]), /permission denied/)
    ok('資料表和內部函式都碰不到')
  }
})

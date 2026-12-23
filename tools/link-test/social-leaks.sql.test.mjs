// 小程式、朋友圈、名片、AI 的對抗式驗收：手上只有普通登入帳號，能不能看到不該看的，或讓 AI 讀到沒有同意的話。
// 每一段都是曾經真的做得到的事。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const J = JSON.stringify, only = process.argv.slice(2), bad = []
await withRoomDatabase(null, async ({ db, person, connect }) => {
  const svc = await connect(); await svc.query('set role service_role')
  const sv = async (fn, ...v) => (await svc.query(`select public.warmth_link__${fn}(${v.map((_, i) => '$' + (i + 1)).join(',')}) v`, v)).rows[0].v
  const step = async (name, fn) => {
    if (only.length && !only.some((x) => name.includes(x))) return
    try { await fn(); console.log('✓ ' + name) } catch (e) { bad.push(name); console.log('✗ ' + name + '\n    ' + String(e.message).split('\n').slice(0, 6).join('\n    ')) }
  }
  const fails = (p, code, why = '') => assert.rejects(p, (e) => e.message.startsWith(code) || assert.fail(`${code} ← ${e.message} ${why}`))
  const crew = (...names) => Promise.all(names.map((n) => person(n)))
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const say = async (p, room, t) => (await p.call('send', room, 'text', t, '{}', id())).id
  const put = (p, room, app, kind, item, iid = id(), ver = null) => p.call('mini_put', room, app, kind, iid, J(item), ver).then((r) => r.item)
  const agree = async (room, f, past, ...who) => { for (const p of who) await p.call('ai_scope', room, f, true, past) }
  const read = async (p, room, f, app = 'chat') => J(await sv('ai_read', p.uid, room, f, app, null, null, null, 400))
  const has = (s, t) => assert.ok(s.includes(t), `少了「${t}」：${s.slice(0, 300)}`), not = (s, t) => assert.ok(!s.includes(t), `多了「${t}」：${s.slice(0, 300)}`)

  await step('AI：同意之前寫的小程式內容，別人後來碰一下也不會變成可以讀', async () => {
    const [a, b] = await crew('甲', '乙'), ab = await pal(a, b), w = await put(b, ab, 'wish', 'wish', { title: '同意之前寫的願望' })
    await agree(ab, 'memoir', false, a, b); await put(b, ab, 'wish', 'wish', { title: '同意之後寫的願望' })
    await put(a, ab, 'wish', 'wish', { state: 'done' }, w.id, w.ver)
    const r = await read(a, ab, 'memoir', null); has(r, '同意之後寫的'); not(r, '同意之前寫的')
  })

  await step('AI：同意的人的回憶裡，補了字的人沒同意就整則不給；他同意了才給', async () => {
    const [a, b, c] = await crew('甲', '乙', '沒同意'); await pal(a, b); await pal(a, c)
    const g = (await a.call('group_create', '週末', [b.id, c.id])).room
    const w = await put(a, g, 'memory', 'memory', { title: '阿里山', body: '甲寫的', data: { t: 'past' } })
    await put(c, g, 'memory', 'memory', { body: '甲寫的。丙補的悄悄話' }, w.id, w.ver)
    for (const p of [a, b, c]) await p.call('mini_mark', w.id, 'agree', J(true))
    await agree(g, 'memory', true, a, b); not(await read(a, g, 'memory', 'memory'), '悄悄話')
    not(J(await a.call('mini', g, 'memory', 0)), '"hands"')
    await agree(g, 'memory', true, c); has(await read(a, g, 'memory', 'memory'), '悄悄話')
    await c.call('ai_scope', g, 'memory', false, false); not(await read(a, g, 'memory', 'memory'), '悄悄話')
  })

  await step('AI：說話的人清空過、離開再回來之前的話，選了「包括之前的」也不給', async () => {
    const [a, b, c] = await crew('甲', '乙', '丙'); await pal(a, b); await pal(a, c)
    const g = (await a.call('group_create', '清空', [b.id, c.id])).room
    await say(b, g, '清空之前說的'); await b.call('clear', g); await say(b, g, '清空之後說的'); await agree(g, 'digest', true, a, b)
    let r = await read(a, g, 'digest'); has(r, '清空之後'); not(r, '清空之前')
    const m = await say(b, g, '離開之前說的'); await b.call('leave', g); not(await read(a, g, 'digest'), '離開之前')
    await a.call('invite', g, [b.id]); not(await read(a, g, 'digest'), '離開之前')
    await agree(g, 'digest', true, b); await agree(g, 'translate', true, a, b); const n = await say(b, g, '回來之後說的')
    r = await read(a, g, 'digest'); has(r, '回來之後'); not(r, '離開之前')
    assert.deepEqual((await sv('ai_text', a.uid, g, [m, n])).map((x) => x.id), [n])
  })

  await step('AI：只同意翻譯、佈置空間、主持人，不能拿來讀整個聊天', async () => {
    const [a, b] = await crew('甲', '乙'), ab = await pal(a, b); await say(b, ab, '聊天裡的話'); await put(b, ab, 'wish', 'wish', { title: '小程式的願望' })
    for (const f of ['translate', 'theme', 'host', 'memoir', 'memory', 'digest', 'assist']) await agree(ab, f, true, a, b)
    for (const [f, app] of [['translate', 'chat'], ['translate', null], ['theme', 'chat'], ['host', 'chat'], ['host', null], ['memoir', 'chat'], ['memory', 'chat'], ['memory', null], ['digest', null], ['assist', 'wish']])
      { await fails(sv('ai_read', a.uid, ab, f, app, null, null, null, 400), 'LINK_BAD', f + app); await fails(a.call('ai_read', ab, f, app), 'LINK_BAD', f + app) }
    for (const f of ['digest', 'assist']) has(await read(a, ab, f), '聊天裡的話')
    for (const f of ['memoir', 'theme']) { const r = await read(a, ab, f, null); has(r, '小程式的願望'); not(r, '聊天裡的話') }
  })

  await step('AI：把第三個人說的話逐則轉發進來，不會變成轉發的人同意的內容', async () => {
    const [a, b, c] = await crew('甲', '轉發的', '第三個人'), ab = await pal(a, b), bc = await pal(b, c)
    const m = await say(c, bc, '只跟你說的事'), own = await say(b, bc, '我自己說的事'); await b.call('forward', [m, own], [ab], false, '', id())
    await agree(ab, 'digest', true, a, b); await agree(ab, 'translate', true, a, b)
    let r = await read(a, ab, 'digest'); has(r, '我自己說的事'); not(r, '只跟你說的事')
    const got = (await a.call('messages', ab)).messages.find((x) => x.body === '只跟你說的事'); assert.ok(got, '人看得到'); assert.equal(got.relay, undefined)
    assert.deepEqual(await sv('ai_text', a.uid, ab, [got.id]), [])
    // 再轉一手也一樣
    const d = (await crew('丁'))[0], ad = await pal(a, d); await a.call('forward', [got.id], [ad], false, '', id()); const again = (await d.call('messages', ad)).messages.find((x) => x.body === '只跟你說的事')
    await d.call('forward', [again.id], [ad], false, '', id()); await agree(ad, 'digest', true, a, d); not(await read(d, ad, 'digest'), '只跟你說的事')
  })

  await step('群裡的 AI 成員：大家都授權了，轉發進來的第三個人的話還是不給它', async () => {
    const [a, b, c] = await crew('甲', '轉發的', '第三個人'), ab = await pal(a, b), bc = await pal(b, c), m = await say(c, bc, '只跟你說的事')
    await db.query("insert into warmth_link_guests(room_id,owner_id,key,name) values ($1,$2,'g1','小說家')", [ab, a.id])
    const epoch = (await a.call('ai', ab)).epoch; for (const p of [a, b]) await p.call('ai', ab, true, null, false, epoch)
    await say(b, ab, '你看這個'); await b.call('forward', [m], [ab], false, '', id())
    const r = await a.call('ai', ab, null, null, true); has(J(r.lines), '你看這個'); not(J(r.lines), '只跟你說的事')
    assert.equal(r.lines.length, 2, '那一則還在，只是不給內容：不然角色會一直等不到最後一句'); assert.ok(r.stamp)
    not(J((await db.query("select warmth_link__circle_lines($1,$2,$2,0,true,null) v", [ab, a.id])).rows[0].v), '只跟你說的事')
  })

  await step('AI 主持人：同意之前在這一局說過的話不給', async () => {
    const [b, c] = await crew('乙', '丙'), bc = await pal(b, c), gm = id(); await db.query("select set_config('warmth.host','on',false)")
    await db.query(`insert into warmth_mini_items(id,room_id,app,kind,author,title,data,state,rev) values ($1,$2,'host','game',$3,'聊','{"t":"talk","by":"ai","round":1,"left":5,"now":{},"ends":"2099-01-01T00:00:00Z"}','',1)`, [gm, bc, b.id])
    await db.query("select set_config('warmth.host','',false)")
    await c.call('host_do', gm, 'say', id(), J({ text: '同意之前說的' })); await agree(bc, 'host', false, b, c); await c.call('host_do', gm, 'say', id(), J({ text: '同意之後說的' }))
    const r = J((await sv('host_turn', b.uid, gm, id(), 'follow', '')).log); has(r, '同意之後'); not(r, '同意之前')
  })

  await step('小程式：分享還蓋著的東西，不會把標題貼到聊天室', async () => {
    const [a, b] = await crew('甲', '乙'), ab = await pal(a, b)
    const book = await put(a, ab, 'diary', 'book', { title: '日記', data: { mode: 'swap' } }), e = await put(b, ab, 'diary', 'entry', { title: '還沒打開的標題', parent: book.id, slot: '2026-12-01' })
    not(J(await a.call('mini_share', ab, 'diary', e.id)), '還沒打開的標題'); not(J(await a.call('mini', ab, 'diary', 0)), '還沒打開的標題')
    const w = await put(b, ab, 'wish', 'wish', { title: '看得到的願望' }); has(J(await a.call('mini_share', ab, 'wish', w.id)), '看得到的願望')
  })

  await step('小程式：匿名投票有人投了就不能改成記名，也看不到誰投', async () => {
    const [a, b, c] = await crew('甲', '乙', '丙'); await pal(a, b); await pal(a, c); const g = (await a.call('group_create', '投票', [b.id, c.id])).room
    const p = await put(a, g, 'poll', 'poll', { title: '選', data: { options: [{ t: '一' }, { t: '二' }], secret: true } }); await b.call('mini_mark', p.id, 'vote', J({ o: [1] }))
    const cur = (await a.call('mini', g, 'poll', 0)).items.find((x) => x.id === p.id); await fails(put(a, g, 'poll', 'poll', { data: { secret: null } }, p.id, cur.ver), 'LINK_TOO_LATE')
    not(J(await a.call('mini', g, 'poll', 0)), `"p":"${b.id}","k":"vote"`)
  })

  const card = (p, c, patch) => p.call('card_save', c, J(patch), null), field = (k, v, see) => (see ? { k, v, see } : { k, v })
  await step('名片：另一個身分不能用備註搜到，封鎖本人也試不出是誰', async () => {
    const [a, b] = await crew('本尊', '好奇的'); await pal(a, b); const oc = id(), day = id()
    await card(a, oc, { purpose: 'oc', alias: true, see: 'public', data: [field('name', '黑羽')] }); await card(a, day, { purpose: 'daily', see: 'public', data: [field('name', '日常')] })
    await db.query("update warmth_link_friends set remark='阿安同學' where user_id=$1 and friend_id=$2", [b.id, a.id])
    for (const c of [oc, day]) await b.call('card_keep', c, true)
    assert.deepEqual((await b.call('card_kept', J({ q: '阿安同學' }))).items.map((x) => x.name), ['日常']); assert.equal((await b.call('card_kept', J({ q: '黑羽' }))).items.length, 1)
    const look = async () => J([await b.call('card', oc, null, null, null, null), (await b.call('card_kept', J({ q: '黑羽' }))).items]); const before = await look()
    await b.call('block', a.id); assert.equal(await look(), before); assert.equal((await b.call('card', day, null, null, null, null)).gone, true)
    // 主人封鎖他：兩張都收掉
    await b.call('unblock', a.id); await a.call('block', b.id); assert.equal((await b.call('card', oc, null, null, null, null)).gone, true)
  })

  await step('名片夾：藏起來再刪掉的、限好友的欄位，舊的那一份也看不到', async () => {
    const [a, c, e] = await crew('主人', '收著的', '不是好友'); await pal(a, c); const day = id(), name = field('name', '日常'), mbti = field('mbti', 'INFP', 'friends')
    const kept = async (p) => J(await p.call('card_kept', J({ id: (await p.call('card_kept')).items[0].id })))
    await card(a, day, { purpose: 'daily', see: 'public', data: [name, mbti, field('about', '會後悔的話')] }); for (const p of [c, e]) await p.call('card_keep', day, true)
    has(await kept(c), 'INFP'); not(await kept(e), 'INFP'); has(await kept(e), '會後悔')
    await card(a, day, { data: [name, mbti, field('about', '會後悔的話', 'friends')] }); has(await kept(c), '會後悔'); not(await kept(e), '會後悔')
    await card(a, day, { data: [name, mbti, field('about', '會後悔的話', 'me')] }); not(await kept(c), '會後悔')
    await card(a, day, { data: [name, mbti] }); for (const p of [c, e]) not(await kept(p), '會後悔')
    await c.call('unfriend', a.id); not(await kept(c), 'INFP'); await card(a, day, { data: [name] }); not(await kept(c), 'INFP'); has(await kept(c), '日常')
  })

  await step('刪掉標籤：動態、共同動態、狀態原本不給看的人，還是看不到', async () => {
    const [a, b, d, late] = await crew('發文的', '看得到的', '同事', '後來的'); for (const p of [b, d, late]) await pal(a, p)
    await db.query('update warmth_link_friends set see_me=true, see_them=true')
    const tag = (await a.call('tag_save', null, '同事', 1, [d.id])).id
    const mid = (await a.call('moment_post', J({ type: 'text', text: '不給同事看', see: 'except', see_ids: [tag], key: id() }))); const m = mid.id ?? mid.moment?.id
    await db.query(`update warmth_link_profiles set privacy = privacy || jsonb_build_object('mood_to', jsonb_build_object('k','not','tags',jsonb_build_array($2::text))) where id=$1`, [a.id, tag])
    const j = id(); await db.query("insert into warmth_link_joints(id,owner) values ($1,$2)", [j, a.id]); await db.query("insert into warmth_link_joint_people(joint,pid,see,see_ids) values ($1,$2,'except',$3)", [j, a.id, [tag]])
    const sees = (p) => p.call('moment', m).then(() => true, () => false), mood = async (p) => (await db.query('select warmth_link__mood_to($1,$2) v', [a.id, p.id])).rows[0].v
    const all = async () => [await sees(b), await sees(d), await mood(b), await mood(d)]
    assert.deepEqual(await all(), [true, false, true, false]); await a.call('tag_drop', tag); assert.deepEqual(await all(), [true, false, true, false])
    assert.deepEqual((await db.query('select see_ids v from warmth_link_joint_people where joint=$1', [j])).rows[0].v, [d.id])
  })

  await step('內部函式：一般帳號一支都不能直接呼叫，也看不到誰改過的紀錄', async () => {
    const { rows } = await db.query("select oid::regprocedure::text f from pg_proc where pronamespace='public'::regnamespace and starts_with(proname,'warmth_link__') and (has_function_privilege('authenticated',oid,'execute') or has_function_privilege('anon',oid,'execute'))")
    assert.deepEqual(rows, []); for (const t of ['warmth_mini_items', 'warmth_link_messages', 'warmth_link_card_kept', 'warmth_link_ai_scopes']) assert.equal((await db.query("select has_table_privilege('authenticated','public.'||$1,'select') v", [t])).rows[0].v, false, t)
  })

  if (bad.length) { console.error('\n沒過：' + bad.join('、')); process.exitCode = 1 }
})

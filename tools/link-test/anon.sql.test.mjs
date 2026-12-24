// 匿名箱與年度回顧的資料規則：主人從任何回傳、錯誤、推播、喚醒、檢舉加封鎖都查不到是誰投的；誰能投；難聽的話先蓋著；年度回顧只有自己的數字。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270327_warmth_link_anon.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v, rows = async (sql, ...v) => (await db.query(sql, v)).rows
  const wire = (s) => async (fn, args = {}) => { const k = Object.keys(args)
    return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
  const join = async (name) => { const p = await person(name); p.name = name; p.rpc = wire(await session(p)); p.again = async () => wire(await session(p)); return p }
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); await y.call('respond', q.id, true) }
  const minor = (p) => db.query(`insert into public.warmth_caps values ($1,'{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [p.uid])
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await db.query(`create table public.warmth_push_subs(user_id uuid); create table public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text not null, title text, body text, url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)`)

  const own = await join('藍瀨'), haru = await join('Haru'), luo = await join('阿落'), out = await join('路過的人'), foe = await join('討厭鬼'), kid = await join('小朋友'), kidpal = await join('小朋友的朋友')
  await pal(own, haru); await pal(own, luo); await pal(own, foe); await pal(own, kid); await pal(kid, kidpal); await minor(kid)
  await own.rpc('friend_set', { p_friend: haru.id, p_patch: { remark: '春天的人' } })
  await db.query('insert into public.warmth_push_subs select user_id from public.warmth_link_profiles')

  // 主人拿到的每一個回傳都過一次濾網：不准出現任何投信的人的編號、名字、代碼、備註、手機送來的 client，也不准有幾點幾分
  const secrets = new Set(), heard = [], raw = own.rpc
  for (const p of [haru, luo, out, foe, kidpal]) [p.id, p.uid, p.code, p.name].forEach((x) => secrets.add(x)); secrets.add('春天的人')
  own.rpc = async (fn, args) => { let r, bad; try { r = await raw(fn, args) } catch (e) { bad = e } heard.push([fn, args, bad ? bad.message : JSON.stringify(r)]); if (bad) throw bad; return r }
  const quiet = () => { for (const [fn, args, s] of heard) { if (!/^(anon|report|moment)/.test(fn)) continue; for (const x of secrets) assert.ok(!s.includes(x), `${fn} ${JSON.stringify(args)} 說出了 ${x}：${s.slice(0, 200)}`)
    const t = s.replace(/"next": ?"[^"]*"/g, '').replace(/"now": ?"[^"]*"/g, ''); assert.ok(!/^(anon|report)/.test(fn) || !/\d\d:\d\d/.test(t), `${fn} 帶出了時間：${t.slice(0, 300)}`) } }
  const ask = async (p, text, o = {}) => { const c = o.client || id(); secrets.add(c); const r = await p.rpc('anon_ask', { p_user: o.code ? null : (o.to || own).id, p_code: o.code || null, p_text: text, p_client: c, p_sure: o.sure || false }); return { ...r, client: c } }
  const arrive = () => db.query("update public.warmth_link_anon set shown_at = shown_at - interval '1 hour' where shown_at > now()")
  const calm = () => db.query("update public.warmth_link_anon set at = at - interval '2 days'; delete from public.warmth_link_rate")
  const letters = async (tab = 'wait') => (await own.rpc('anon_letters', { p_tab: tab })).items
  const rev = (p) => one('select rev::text v from public.warmth_friend_pulse where pid = $1', p.id)
  const queue = () => rows('select user_id, title, body, url, tag, due_at from public.warmth_push_queue where cancelled_at is null and sent_at is null order by due_at')

  // ---------- 預設關著 ----------
  let me = await own.rpc('anon'); assert.equal(me.box.open, false); assert.equal(me.box.who, 'friends'); assert.equal(me.box.code, undefined)
  assert.equal(await one('select count(*)::int v from public.warmth_link_anon_boxes'), 0, '只是看看不會多一列')
  const shut = 'LINK_NOT_FOUND: 這個匿名箱沒有開，或是連結換過了', same = async (p) => assert.rejects(p, (e) => { assert.equal(e.message, shut); return true })
  await same(haru.rpc('anon_box', { p_user: own.id })); await same(ask(haru, '在嗎')); await same(haru.rpc('anon_box', { p_user: id() })); await same(haru.rpc('anon_box', { p_code: 'AAAABBBBCCCC' })); await same(haru.rpc('anon_box'))
  ok('預設關著；沒開、沒有這個人、連結不對，外面看起來都一樣')

  // ---------- 誰可以投 ----------
  me = await own.rpc('anon_set', { p_patch: { open: true, prompt: '  今年 想問我\n什麼  ' } }); assert.equal(me.box.open, true); assert.equal(me.box.prompt, '今年 想問我 什麼'); assert.match(me.box.code, /^[2-9A-HJ-NP-Z]{12}$/)
  const code = me.box.code
  await foe.call('block', own.id)
  const enter = async (p, how) => { try { const b = await p.rpc('anon_box', how); assert.equal(b.owner.nickname, '藍瀨'); return true } catch (e) { assert.equal(e.message, shut); return false } }
  for (const [who, stranger, link] of [['friends', false, false], ['link', false, true], ['all', true, true]]) {
    await own.rpc('anon_set', { p_patch: { who } })
    assert.deepEqual([await enter(haru, { p_user: own.id }), await enter(haru, { p_code: code }), await enter(out, { p_user: own.id }), await enter(out, { p_code: code }), await enter(out, { p_user: own.id, p_code: code }), await enter(foe, { p_user: own.id }), await enter(foe, { p_code: code }), await enter(kid, { p_user: own.id }), await enter(kidpal, { p_code: code })],
      [true, true, stranger, link, link, false, false, true, link], who)
  }
  await minor(kidpal); assert.equal(await enter(kidpal, { p_code: code }), false, '受保護的帳號不能投給不是好友的人'); await same(ask(kidpal, '你好', { code }))
  await kid.rpc('anon_set', { p_patch: { open: true, who: 'all' } }); const kc = await one('select code v from public.warmth_link_anon_boxes where user_id = $1', kid.id)
  assert.equal(await one('select who v from public.warmth_link_anon_boxes where user_id = $1', kid.id), 'friends', '受保護的帳號只能開給好友'); assert.equal((await kid.rpc('anon')).box.only, true)
  await db.query("update public.warmth_link_anon_boxes set who = 'all' where user_id = $1", [kid.id]); assert.equal(await enter(out, { p_code: kc }), false, '就算資料裡寫所有人也一樣'); await kid.rpc('anon_set', { p_patch: { open: false } })
  me = await own.rpc('anon_set', { p_patch: { code: true, who: 'link' } }); assert.notEqual(me.box.code, code); assert.equal(await enter(out, { p_code: code }), false, '換了連結，舊的就打不開'); assert.equal(await enter(out, { p_code: me.box.code.toLowerCase().replace(/(....)/g, '$1 ') }), true, '小寫、有空格也認得')
  await fails(own.rpc('anon_set', { p_patch: { who: 'everyone' } }), 'LINK_BAD'); await fails(own.rpc('anon_set', { p_patch: { prompt: '傳裸照給我' } }), 'LINK_SAFETY'); await fails(ask(own, '自己問自己'), 'LINK_BAD')
  assert.deepEqual((await haru.rpc('anon')).pals, [own.id]); assert.deepEqual((await foe.rpc('anon')).pals, []); assert.equal((await haru.rpc('anon_box', { p_user: own.id })).code, undefined, '連結的代碼只給主人')
  const link = me.box.code
  ok('好友、有連結、所有人；封鎖、受保護的帳號、換過的連結都進不來')

  // ---------- 投信 ----------
  const before = await rev(own); await fails(ask(haru, '  \n '), 'LINK_BAD'); await fails(ask(haru, '字'.repeat(301)), 'LINK_TOO_BIG'); await fails(ask(haru, '傳裸照'), 'LINK_SAFETY')
  const a1 = await ask(haru, '如果可以回到今年的某一天，\n\n\n\n你會選哪一天？'), a1b = await ask(haru, '不一樣的字', { client: a1.client })
  assert.equal(a1b.id, a1.id, '重送不會變兩封'); assert.equal(await one('select count(*)::int v from public.warmth_link_anon'), 1); assert.equal(await one('select text v from public.warmth_link_anon'), '如果可以回到今年的某一天，\n\n你會選哪一天？')
  const due = new Date(a1.due), lead = (due - Date.now()) / 60000; assert.ok(due.getUTCMinutes() % 30 === 0 && due.getUTCSeconds() === 0 && lead > 4.9 && lead < 35.1, '整點或半點，至少五分鐘之後：' + a1.due)
  const a2 = await ask(out, '你最近在聽什麼歌', { code: link }), a3 = await ask(luo, '謝謝你上次陪我聊到半夜')
  assert.equal((await own.rpc('anon')).n.wait, 0, '還沒到收信的時間，主人什麼都看不到'); assert.deepEqual(await letters(), []); await fails(own.rpc('anon_open', { p_id: a1.id }), 'LINK_NOT_FOUND'); await fails(own.rpc('anon_answer', { p_id: a1.id, p_text: '嗯' }), 'LINK_NOT_FOUND')
  assert.equal(await rev(own), before, '投信的那一刻不喚醒主人')
  let q = await queue(); assert.equal(q.length, new Set([a1.due, a2.due, a3.due]).size, '同一班的信合成一則'); assert.ok(q.every((x) => x.user_id === own.uid && x.body === '收到新的信' && x.url === '/link/social/anon')); assert.ok(Math.abs(q[0].due_at - due) < 1500, '到收信的時間才通知')
  await arrive(); me = await own.rpc('anon'); assert.deepEqual([me.n.wait, me.n.fresh], [3, 3])
  let got = await letters(); assert.equal(got.length, 3); assert.ok(got.every((l) => l.fresh)); assert.deepEqual([...new Set(got.flatMap(Object.keys))].sort(), ['day', 'fresh', 'id', 'text'], '給主人的只有這幾樣')
  assert.deepEqual(got.map((l) => l.id), got.map((l) => l.id).sort(), '同一天的照亂數編號排，看不出先後'); assert.ok(got.every((l) => /^\d{4}-\d\d-\d\d$/.test(l.day)))
  assert.equal((await own.rpc('anon')).n.fresh, 0); assert.ok(!got.some((l) => l.id === a1.client), '編號不是手機送來的那個')
  for (const p of [haru, luo, out]) { await fails(p.rpc('anon_open', { p_id: a1.id }), 'LINK_NOT_FOUND'); await fails(p.rpc('anon_answer', { p_id: a1.id, p_text: '我來回' }), 'LINK_NOT_FOUND'); await fails(p.rpc('anon_act', { p_id: a1.id, p_do: 'drop' }), 'LINK_NOT_FOUND') }
  quiet(); ok('整點和半點一起送到，主人只拿到編號、內容、哪一天')

  // ---------- 回答 ----------
  await db.query('delete from public.warmth_push_queue')
  await fails(own.rpc('anon_answer', { p_id: a1.id, p_text: ' ' }), 'LINK_BAD'); await fails(own.rpc('anon_answer', { p_id: a1.id, p_text: '字'.repeat(1001) }), 'LINK_TOO_BIG'); await fails(own.rpc('anon_answer', { p_id: a1.id, p_text: '嗯', p_place: 'moment' }), 'LINK_BAD'); await fails(own.rpc('anon_answer', { p_id: a1.id, p_text: '嗯', p_moment: id() }), 'LINK_NOT_FOUND')
  let l1 = await own.rpc('anon_answer', { p_id: a1.id, p_text: '八月在海邊的那天', p_place: 'page' }); assert.equal(l1.answer, '八月在海邊的那天'); assert.equal(l1.edited, undefined)
  q = await queue(); assert.equal(q.length, 1); assert.equal(q[0].user_id, haru.uid); const wait = (q[0].due_at - Date.now()) / 1000; assert.ok(wait > 55 && wait < 665, '晚一點才通知：' + wait); assert.ok(!(q[0].title + q[0].body).includes('藍瀨'), '鎖定畫面不說是誰的箱子')
  const l3 = await own.rpc('anon_answer', { p_id: a3.id, p_text: '下次換你請宵夜', p_place: 'only' }); assert.equal(l3.place, 'only')
  assert.deepEqual((await letters('done')).map((l) => l.id), [a3.id, a1.id], '回過的照自己回答的先後'); assert.deepEqual((await letters()).map((l) => l.id), [a2.id])
  const page = async (p, how = { p_user: own.id }) => (await p.rpc('anon_box', how)).items
  assert.deepEqual((await page(haru)).map((x) => [x.ask, x.answer, x.mine]), [['如果可以回到今年的某一天，\n\n你會選哪一天？', '八月在海邊的那天', true]]); assert.equal((await page(luo))[0].mine, undefined, '不是自己的就不說'); assert.equal((await page(out, { p_code: link })).length, 1); assert.equal((await page(own))[0].mine, undefined)
  let sent = await luo.rpc('anon_sent'); assert.deepEqual(sent.items.map((x) => [x.state, x.answer, x.page, x.fresh]), [['done', '下次換你請宵夜', false, true]]); assert.equal(sent.people[own.id].nickname, '藍瀨'); assert.equal((await luo.rpc('anon_sent')).items[0].fresh, false)
  assert.deepEqual((await haru.rpc('anon')).sent, { n: 1, fresh: 1 }); assert.deepEqual((await out.rpc('anon_sent')).items.map((x) => [x.state, x.answer]), [['sent', undefined]])
  l1 = await own.rpc('anon_answer', { p_id: a1.id, p_text: '八月在海邊的那天。還有你在的時候', p_place: 'page' }); assert.equal(l1.edited, true); assert.equal((await haru.rpc('anon_sent')).items[0].edited, true); assert.equal((await queue()).length, 2, '改字不會再通知一次')
  await own.rpc('anon_act', { p_id: a1.id, p_do: 'only' }); assert.deepEqual(await page(luo), []); assert.equal((await haru.rpc('anon_sent')).items[0].page, false); await own.rpc('anon_act', { p_id: a1.id, p_do: 'page' }); assert.equal((await page(luo)).length, 1)
  await own.rpc('anon_act', { p_id: a3.id, p_do: 'take' }); assert.equal((await luo.rpc('anon_sent')).items[0].state, 'sent'); assert.equal((await letters()).length, 2); await fails(own.rpc('anon_act', { p_id: a3.id, p_do: 'page' }), 'LINK_BAD')
  await own.rpc('anon_act', { p_id: a1.id, p_do: 'drop' }); assert.equal((await haru.rpc('anon_sent')).items[0].state, 'back'); assert.deepEqual(await page(luo), []); await own.rpc('anon_act', { p_id: a1.id, p_do: 'undrop' }); assert.equal((await haru.rpc('anon_sent')).items[0].answer, '八月在海邊的那天。還有你在的時候')
  await own.rpc('anon_act', { p_id: a2.id, p_do: 'aside' }); assert.equal((await letters('aside')).length, 1); assert.equal((await out.rpc('anon_sent')).items[0].state, 'sent', '放一邊，投信的人看不出來'); await own.rpc('anon_act', { p_id: a2.id, p_do: 'back' }); await fails(own.rpc('anon_act', { p_id: a2.id, p_do: 'peek' }), 'LINK_BAD')
  await own.rpc('anon_set', { p_patch: { open: false } }); await same(haru.rpc('anon_box', { p_user: own.id })); assert.equal((await haru.rpc('anon_sent')).items[0].state, 'done', '箱子關了，自己問到的回答還在'); assert.equal((await page(own)).length, 1, '主人自己還看得到'); await own.rpc('anon_set', { p_patch: { open: true } })
  quiet(); ok('回答放在箱子上或只給投信的人；改、收回、丟掉都對得上')

  // ---------- 發成動態 ----------
  if (await one("select to_regclass('public.warmth_link_moments') is not null v")) {
    const mo = id(), theirs = id(); await own.rpc('moment_post', { p_id: mo, p_data: { text: '在聽雨聲', anon: { ask: '你最近在聽什麼歌' }, who: 'friends' } }); await haru.rpc('moment_post', { p_id: theirs, p_data: { text: '別人的' } })
    await fails(own.rpc('anon_answer', { p_id: a2.id, p_text: '在聽雨聲', p_place: 'only', p_moment: theirs }), 'LINK_NOT_FOUND')
    assert.equal((await own.rpc('anon_answer', { p_id: a2.id, p_text: '在聽雨聲', p_place: 'only', p_moment: mo })).post, mo)
    assert.deepEqual((await out.rpc('anon_sent')).items.map((x) => [x.answer, x.post]), [['在聽雨聲', undefined]], '陌生人看不到那則動態，就不給編號'); await pal(own, out); assert.equal((await out.rpc('anon_sent')).items[0].post, undefined, '成為好友了，但還沒讓他看動態'); await own.rpc('friend_set', { p_friend: out.id, p_patch: { see_me: true } }); assert.equal((await out.rpc('anon_sent')).items[0].post, mo); await own.call('unfriend', out.id)
    await own.rpc('moment_drop', { p_id: mo }); assert.equal((await letters('done')).find((l) => l.id === a2.id).post, undefined)
    ok('發成動態：只能連自己的那一則，看不到的人不給編號')
  } else console.log('⚠ 沒有動態的資料表，跳過「發成動態」')

  // ---------- 不收這個人的信 ----------
  await calm(); await db.query('delete from public.warmth_push_queue'); const b1 = await ask(haru, '你是不是討厭我'), b2 = await ask(haru, '第二封'); await arrive(); got = await letters(); assert.ok(got.some((l) => l.id === b1.id) && got.some((l) => l.id === b2.id))
  const r1 = await own.rpc('anon_act', { p_id: b1.id, p_do: 'block' }); assert.deepEqual(Object.keys(r1).sort(), ['blocked', 'day', 'id', 'text'], '不說擋到誰'); got = await letters(); assert.ok(!got.some((l) => l.id === b1.id), '擋掉的那封一起收走')
  assert.ok(got.some((l) => l.id === b2.id && !l.blocked), '同一個人的另一封還在，也不說他們是同一個人'); await db.query('delete from public.warmth_push_queue')
  const v1 = await ask(haru, '還是想問'), vs = (await haru.rpc('anon_sent')).items; assert.deepEqual(Object.keys(v1).sort(), Object.keys(a1).sort(), '投信的人看到的回應一模一樣'); assert.deepEqual(vs.slice(0, 1).map((x) => [x.text, x.state]), [['還是想問', 'way']]); assert.equal((await queue()).length, 0)
  await arrive(); assert.equal((await haru.rpc('anon_sent')).items[0].state, 'sent'); assert.ok(!(await letters()).some((l) => l.id === v1.id || l.text === '還是想問')); await fails(own.rpc('anon_open', { p_id: v1.id }), 'LINK_NOT_FOUND')
  const list = await own.rpc('anon_blocks'); assert.deepEqual(list.map((x) => [x.id, x.text]), [[b1.id, '你是不是討厭我']]); assert.equal((await own.rpc('anon')).n.blocks, 1)
  await own.rpc('anon_act', { p_id: b2.id, p_do: 'block' }); await own.rpc('anon_act', { p_id: b1.id, p_do: 'unblock' }); assert.equal((await own.rpc('anon_blocks')).length, 1, '兩封各算一筆，放出一封不會說另一封也是他'); await calm(); const v2 = await ask(haru, '第三次'); await arrive(); assert.ok(!(await letters()).some((l) => l.id === v2.id))
  await own.rpc('anon_act', { p_id: b2.id, p_do: 'unblock' }); await calm(); const v3 = await ask(haru, '現在呢'); await arrive(); assert.ok((await letters()).some((l) => l.id === v3.id)); await own.rpc('anon_act', { p_id: b1.id, p_do: 'undrop' }); assert.ok((await letters()).some((l) => l.id === b1.id), '復原：放出來、把信拿回來')
  assert.equal(await one('select count(*)::int v from public.warmth_link_blocks where user_id = $1', own.id), 0, '和封鎖好友是兩回事')
  quiet(); ok('不收這個人的信：主人不知道是誰，投信的人不知道被擋')

  // ---------- 檢舉不會變成試探 ----------
  await calm(); const ghost = await join('從沒見過的人'); [ghost.id, ghost.uid, ghost.code, ghost.name].forEach((x) => secrets.add(x)); const x1 = await ask(ghost, '很煩的一封信', { code: link }); await arrive(); await letters()
  if (await one("select to_regprocedure('public.warmth_link_report_item(text,text,text,text)') is not null v")) {
    const done = await own.rpc('report_item', { p_kind: 'anon', p_ref: x1.id, p_reason: '騷擾', p_note: '' }); assert.deepEqual(done, { count: 1, hidden: false })
    const rep = (await rows("select target, ref, evidence from public.warmth_link_reports where kind = 'anon'"))[0]; assert.equal(rep.target, null); assert.equal(rep.evidence.text, '很煩的一封信'); assert.ok(!JSON.stringify(rep).includes(ghost.id))
    await fails(own.call('block', ghost.id), 'LINK_NOT_FOUND'); assert.equal(await one('select sender v from public.warmth_link_anon where id = $1', rep.ref), ghost.id, '管理員從資料庫查得到')
    assert.equal((await letters()).find((l) => l.id === x1.id).reported, true); await fails(ghost.rpc('report_item', { p_kind: 'anon', p_ref: x1.id, p_reason: '騷擾', p_note: '' }), 'LINK_NOT_FOUND'); await fails(luo.rpc('report_item', { p_kind: 'anon', p_ref: x1.id, p_reason: '騷擾', p_note: '' }), 'LINK_NOT_FOUND')
    // 公開的回答：看得到的人可以檢舉，三個人之後從頁面收起來，投信的人自己那一份還在
    assert.equal((await page(luo)).length, 1); await fails(foe.rpc('report_item', { p_kind: 'anon', p_ref: a1.id, p_reason: '騷擾', p_note: '' }), 'LINK_NOT_FOUND'); await own.rpc('anon_set', { p_patch: { who: 'all' } })
    assert.equal((await luo.rpc('report_item', { p_kind: 'anon', p_ref: a1.id, p_reason: '騷擾', p_note: '' })).count, 1); assert.equal((await haru.rpc('report_item', { p_kind: 'anon', p_ref: a1.id, p_reason: '騷擾', p_note: '' })).count, 2)
    assert.equal(await one("select target v from public.warmth_link_reports where ref = $1 limit 1", a1.id + ':answer'), own.id); assert.equal((await page(out)).length, 1); assert.equal((await out.rpc('report_item', { p_kind: 'anon', p_ref: a1.id, p_reason: '騷擾', p_note: '' })).hidden, true); assert.deepEqual(await page(out), [])
    assert.equal((await letters('done')).find((l) => l.id === a1.id).hidden, true); assert.equal((await haru.rpc('anon_sent')).items.find((x) => x.id === a1.id).answer, '八月在海邊的那天。還有你在的時候'); await own.rpc('anon_set', { p_patch: { who: 'link' } })
    ok('檢舉一封信不說是誰，也不能拿封鎖去試；公開的回答三個人檢舉就先藏起來')
  } else console.log('⚠ 沒有共用的檢舉函式，跳過')

  // ---------- 難聽的話、連結 ----------
  const rude = (t) => one('select public.warmth_link__anon_rude($1) v', t)
  for (const t of ['你去死', '你 去 死 啦', '去，死', '白癡喔', 'Fuck you', 'f u c k', 'K.Y.S', '看這個 https://a.example/x', '加我 abc.com 很好賺', 'www.gift', '知道你住哪裡', '贱人', '你媽死了', '白\u200b癡', '智\u200d障', 'ｆｕｃｋ', '看ｈｔｔｐｓ：／／a.example']) assert.equal(await rude(t), true, t)
  for (const t of ['我笑死', '過去死掉的那隻貓叫什麼', '你喜歡下雨天嗎？', '今年去哪裡玩最開心', '考試要怎麼準備…', '3.5 公里跑多久', '你覺得 v2.0 好用嗎', '要不要一起去看海', '聽說你搬家了，過得好嗎', 'What are you reading?']) assert.equal(await rude(t), false, t)
  const neat = (t) => one('select public.warmth_link__anon_text($1) v', t); for (const [t, to] of [['\u202e反過來\u202c的字\u200b', '反過來的字'], ['一\r\n\n \n\n二\t三', '一\n\n二 三'], ['\u200b\u200d\ufe0f', ''], ['　\u2800\u3164 ', ''], ['👩‍👧 帶我去', '👩‍👧 帶我去'], ['　空兩格', '空兩格']]) assert.equal(await neat(t), to)
  await calm(); await fails(ask(luo, '\u200b\u2800'), 'LINK_BAD'); assert.deepEqual(await luo.rpc('anon_ask', { p_user: own.id, p_code: null, p_text: '你這個人渣', p_client: id() }), { rude: true }); assert.equal(await one("select count(*)::int v from public.warmth_link_anon where text = '你這個人渣'"), 0, '先問一次，還沒存')
  const h1 = await ask(luo, '你這個人渣', { sure: true }), h2 = await ask(luo, '看這個 https://a.example', { sure: true }); await arrive(); got = await letters(); const held = got.find((l) => l.id === h1.id); assert.deepEqual(Object.keys(held).sort(), ['day', 'fresh', 'held', 'id'], '蓋著：只說有一封'); assert.ok(!heard.at(-1)[2].includes('人渣'))
  await fails(own.rpc('anon_answer', { p_id: h1.id, p_text: '嗯' }), 'LINK_BAD'); assert.equal((await own.rpc('anon_open', { p_id: h1.id })).text, '你這個人渣'); assert.equal((await letters()).find((l) => l.id === h1.id).text, '你這個人渣', '打開過就不再蓋著')
  await own.rpc('anon_act', { p_id: h2.id, p_do: 'block' }); assert.equal((await own.rpc('anon_blocks'))[0].text, '', '沒打開過的，名單上也不露內容'); await own.rpc('anon_act', { p_id: h2.id, p_do: 'unblock' })
  quiet(); ok('難聽的話和連結先蓋著，投的人會先被問一次')

  // ---------- 封鎖好友、刪好友、刪帳號：信都還在 ----------
  await calm(); const g1 = await ask(luo, '其實我想道歉'), g2 = await ask(haru, '新年快樂'); await arrive(); const n0 = (await letters()).length, shape = JSON.stringify((await letters()).filter((l) => [g1.id, g2.id].includes(l.id)))
  await own.call('block', luo.id); assert.equal((await letters()).length, n0, '封鎖好友之後信不會少，不然就知道是他'); assert.deepEqual((await luo.rpc('anon_sent')).items, [], '被封鎖的那邊什麼都看不到'); assert.equal((await luo.rpc('anon')).sent.n, 0)
  await own.rpc('anon_answer', { p_id: g1.id, p_text: '沒事' }); assert.ok(!(await queue()).some((x) => x.user_id === luo.uid), '封鎖的人不通知'); await own.rpc('anon_act', { p_id: g1.id, p_do: 'take' }); await own.call('unblock', luo.id)
  await db.query('delete from auth.users where id = $1', [haru.uid]); assert.equal((await letters()).length, n0, '刪掉帳號，信也還在'); assert.equal(await one('select sender v from public.warmth_link_anon where id = $1', g2.id), null)
  assert.equal(JSON.stringify((await letters()).filter((l) => [g1.id, g2.id].includes(l.id))), shape, '樣子完全沒變'); assert.equal((await own.rpc('anon_answer', { p_id: g2.id, p_text: '新年快樂', p_place: 'page' })).answer, '新年快樂'); await own.rpc('anon_act', { p_id: g2.id, p_do: 'block' }); assert.equal((await own.rpc('anon_blocks')).length, 1)
  quiet(); ok('封鎖、刪好友、刪帳號都不會讓信不見')

  // ---------- 上限、同時送、拿回來 ----------
  await calm(); const zed = await join('Zed'), many = await Promise.all([zed.again(), zed.again(), zed.again(), zed.again(), zed.again()]), c0 = id(); await own.rpc('anon_set', { p_patch: { who: 'all' } }); await db.query('delete from public.warmth_push_queue')
  const twice = await Promise.all(many.slice(0, 2).map((r) => r('anon_ask', { p_user: own.id, p_code: null, p_text: '同一封', p_client: c0 }))); assert.equal(twice[0].id, twice[1].id)
  const race = await Promise.allSettled(many.map((r, i) => r('anon_ask', { p_user: own.id, p_code: null, p_text: '第 ' + i + ' 封', p_client: id() }))); assert.equal(race.filter((r) => r.status === 'fulfilled').length, 2, '一天三封，同時送也一樣'); assert.ok(race.filter((r) => r.reason).every((r) => r.reason.message.startsWith('LINK_RATE')))
  const mine = (await zed.rpc('anon_sent')).items; assert.deepEqual(await zed.rpc('anon_sent_act', { p_id: mine[0].id, p_do: 'recall' }), { text: mine[0].text }); assert.equal((await zed.rpc('anon_sent')).items.length, 2); assert.equal((await queue()).filter((x) => x.user_id === own.uid).length >= 1, true)
  for (const m of mine.slice(1)) await zed.rpc('anon_sent_act', { p_id: m.id, p_do: 'recall' }); assert.equal((await queue()).filter((x) => x.user_id === own.uid).length, 0, '那一班的信都拿回去了，就不通知'); await fails(luo.rpc('anon_sent_act', { p_id: mine[0].id, p_do: 'recall' }), 'LINK_NOT_FOUND')
  const z1 = await zed.rpc('anon_ask', { p_user: own.id, p_code: null, p_text: '送到之後', p_client: id() }); await arrive(); await fails(zed.rpc('anon_sent_act', { p_id: z1.id, p_do: 'recall' }), 'LINK_TOO_LATE'); await zed.rpc('anon_sent_act', { p_id: z1.id, p_do: 'off' }); assert.equal((await zed.rpc('anon_sent')).items.length, 0); assert.ok((await letters()).some((l) => l.id === z1.id), '收掉只是自己看不到'); await zed.rpc('anon_sent_act', { p_id: z1.id, p_do: 'on' }); assert.equal((await zed.rpc('anon_sent')).items.length, 1)
  await db.query("insert into public.warmth_link_anon(owner, client, text, shown_at) select $1, gen_random_uuid(), '塞滿 ' || g, now() - interval '1 day' * (g % 40) from generate_series(1, 500) g", [own.id]); await calm(); await fails(ask(zed, '還有位子嗎'), 'LINK_LIMIT')
  let seen = [], last = null; for (let i = 0; i < 40; i++) { const r = await own.rpc('anon_letters', { p_tab: 'wait', p_after: last }); seen.push(...r.items); last = r.items.at(-1)?.id; if (!r.more) break } assert.equal(new Set(seen.map((l) => l.id)).size, seen.length, '翻頁不重複'); assert.equal(seen.length, (await own.rpc('anon')).n.wait, '也不漏'); assert.ok(seen.every((l, i) => !i || l.day <= seen[i - 1].day))
  await db.query("update public.warmth_link_anon set answer = '好', place = 'page', answered_at = now() - interval '1 minute' * (random() * 5)::int where text like '塞滿%'"); seen = []; last = null; for (let i = 0; i < 40; i++) { const r = await zed.rpc('anon_box', { p_user: own.id, p_after: last }); seen.push(...r.items); last = r.items.at(-1)?.id; if (!r.more) break } assert.equal(new Set(seen.map((l) => l.id)).size, seen.length); assert.equal(seen.length, await one("select count(*)::int v from public.warmth_link_anon where owner = $1 and place = 'page' and hidden_at is null and gone_at is null", own.id), '公開的問答翻得完'); await db.query("delete from public.warmth_link_anon where text like '塞滿%'")
  await db.query('delete from public.warmth_link_rate'); const spam = []; for (let i = 0; i < 7; i++) { const u = id(); await db.query('insert into auth.users(id, email) values ($1, $2)', [u, u + '@test.invalid'])
    const p = await one("insert into public.warmth_link_profiles(user_id, code, nickname) values ($1, 'AAAABBB' || $2, '箱主') returning id v", u, String(i + 2)); await db.query("insert into public.warmth_link_anon_boxes(user_id, open, who, code) values ($1, true, 'all', public.warmth_link__anon_code())", [p]); spam.push({ id: p }) }
  let n = 0; for (const p of spam) for (let i = 0; i < 3; i++) try { await zed.rpc('anon_ask', { p_user: p.id, p_code: null, p_text: '大量 ' + i, p_client: id() }); n++ } catch (e) { assert.ok(e.message.startsWith('LINK_RATE'), e.message) } assert.equal(n, 20, '一天最多二十封')
  quiet(); ok('一天三封、二十封、箱子五百封；同時送不會多；送到之前可以拿回來；翻頁不重複不漏')

  // ---------- 卡片 ----------
  assert.deepEqual(await one('select public.warmth_link__card_anon($1, null, $2) v', own.id, { t: 'anon', id: 'x' }), { id: link, title: '今年 想問我 什麼', sub: '不會知道是誰投的', body: '[匿名箱] 今年 想問我 什麼' })
  await fails(db.query('select public.warmth_link__card_anon($1, null, $2)', [luo.id, { t: 'anon', id: link }]), 'LINK_BAD'); await own.rpc('anon_set', { p_patch: { open: false } }); await fails(db.query('select public.warmth_link__card_anon($1, null, $2)', [own.id, { t: 'anon' }]), 'LINK_BAD'); await own.rpc('anon_set', { p_patch: { open: true } })
  ok('卡片只能傳自己開著的箱子')

  // ---------- 整理 ----------
  await db.query('delete from public.warmth_link_anon'); const row = (o) => { const x = { owner: own.id, client: id(), text: '舊信', shown_at: new Date(Date.now() - 864e5 * 2), ...o }, k = Object.keys(x); return db.query(`insert into public.warmth_link_anon(${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')})`, Object.values(x)) }
  const days = (d) => new Date(Date.now() - 864e5 * d); await row({ text: '一年沒回', shown_at: days(370), sender: luo.id }); await row({ text: '一年沒回但檢舉過', shown_at: days(370), reported_at: days(300) }); await row({ text: '丟掉了，投的人還看著', gone_at: days(5), sender: luo.id }); await row({ text: '兩邊都收掉了', gone_at: days(5), off_at: days(3), sender: luo.id })
  await row({ text: '回過的老信', shown_at: days(500), answer: '好', place: 'page', answered_at: days(499), sender: luo.id, off_at: days(31) }); await row({ text: '擋掉的', void: true, sender: null }); await db.query('select public.warmth_link__anon_sweep()')
  assert.deepEqual((await rows('select text, sender is null as gone from public.warmth_link_anon order by text')).map((x) => [x.text, x.gone]).sort(), [['一年沒回但檢舉過', true], ['丟掉了，投的人還看著', false], ['回過的老信', true]].sort())
  ok('整理：丟掉的等兩邊都不要了才刪；投信的人收掉一個月，連是誰都不留')

  // ---------- 年度回顧 ----------
  const y = 2026, solo = await join('新來的'), friend = await join('朋友'); await pal(solo, friend); const room = (await solo.call('rooms')).rooms[0].id
  let r = await solo.rpc('year_mine', { p_year: y }); assert.equal(r.year, y); assert.equal(r.talk.n, 0); assert.equal(r.talk.hours.length, 24); assert.equal(r.talk.daily.length, 365); assert.equal(r.talk.best, null); assert.equal(r.mini.n, 0); assert.deepEqual(r.months, Array(12).fill(0)); assert.equal(r.days.n, 0)
  const say = (who, at, kind = 'text', body = '你好', more = '') => db.query(`insert into public.warmth_link_messages(room_id, sender_id, kind, body, created_at${more && ', recalled_at'}) values ($1,$2,$3,$4,$5${more && ', now()'})`, [room, who.id, kind, body, at])
  await say(solo, '2026-01-01 00:30+08', 'text', '新年快樂'); await say(solo, '2025-12-31 23:59+08', 'text', '去年的'); await say(solo, '2027-01-01 00:00+08', 'text', '明年的'); await say(solo, '2026-08-03 14:10+08', 'text', '一二三'); await say(solo, '2026-08-03 14:20+08', 'voice', ''); await say(solo, '2026-08-04 02:00+08', 'sticker', ''); await say(solo, '2026-08-05 10:00+08', 'text', '收回的', 'x'); await say(solo, '2026-08-05 10:00+08', 'system', '加入了'); await say(friend, '2026-08-03 14:11+08', 'text', '朋友說的話不算')
  await db.query("insert into public.warmth_mini_items(id, room_id, app, kind, author, title, made) values (gen_random_uuid(), $1, 'todo', 'task', $2, '我列的', '2026-05-05'), (gen_random_uuid(), $1, 'todo', 'task', $3, '朋友列的', '2026-05-05')", [room, solo.id, friend.id])
  const pairOf = [solo.id, friend.id].sort(); await db.query("insert into public.warmth_link_days(a, b, author, kind, title, day, yearly, shared, created_at) values ($1,$2,$3,'day','我寫的日子','2020-03-04',true,false,'2026-03-01'), ($1,$2,$4,'day','朋友偷偷寫的','2026-03-05',false,false,'2026-03-01'), ($1,$2,$4,'day','朋友分享的','2026-06-07',false,true,'2026-03-01')", [...pairOf, solo.id, friend.id])
  r = await solo.rpc('year_mine', { p_year: y }); assert.deepEqual([r.talk.n, r.talk.chars, r.talk.days, r.talk.voice, r.talk.sticker, r.talk.rooms], [4, 7, 3, 1, 1, 1]); assert.deepEqual(r.talk.best, { day: '2026-08-03', n: 2 }); assert.deepEqual([r.talk.hours[0], r.talk.hours[14], r.talk.hours[2]], [1, 2, 1]); assert.deepEqual([r.talk.daily[0], r.talk.daily[214], r.talk.daily.reduce((a, b) => a + b)], [1, 2, 4])
  assert.deepEqual(r.months, [1, 0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0]); assert.deepEqual(r.mini.list, [{ app: 'todo', kind: 'task', n: 1 }]); assert.equal(r.days.n, 2); assert.deepEqual(r.days.list.map((d) => d.title), ['我寫的日子'], '別人寫的標題不給')
  assert.ok(!JSON.stringify(r).includes('朋友'), '沒有任何別人的字'); assert.equal((await solo.rpc('year_mine', { p_year: 2025 })).talk.n, 1); await fails(solo.rpc('year_mine', { p_year: 2099 }), 'LINK_BAD'); await fails(solo.rpc('year_mine', { p_year: null }), 'LINK_BAD')
  if (await one("select to_regclass('public.warmth_link_moments') is not null v")) {
    const post = async (at, text, more = {}) => { const m = id(); await solo.rpc('moment_post', { p_id: m, p_data: { text, ...more } }); await db.query('update public.warmth_link_moments set at = $2 where id = $1', [m, at]); return m }
    const photo = async (who) => { const m = id(); await who.rpc('media_put', { p_id: m, p_data: 'data:image/png;base64,' + Buffer.from(m).toString('base64'), p_info: { w: 10, h: 10 } }); return m }
    const open = await photo(solo), secret = await photo(solo); await post('2026-02-02 12:00+08', '海', { photos: [{ id: open }] }); await post('2026-02-03 12:00+08', '自己看的', { photos: [{ id: secret }], who: 'me' }); await post('2025-05-05 12:00+08', '去年')
    r = await solo.rpc('year_mine', { p_year: y }); assert.equal(r.posts.n, 2); assert.equal(r.posts.photos, 2); assert.deepEqual(r.posts.pics, [{ id: open, m: 2 }], '只有自己看的照片不放進可以分享的頁面'); assert.deepEqual(r.posts_months.slice(0, 3), [0, 2, 0])
  }
  ok('年度回顧：只數自己的，台灣時間切年，別人的字一個都沒有')

  quiet(); ok(`主人這一路聽到的 ${heard.length} 個回應，都沒有說出是誰`)
})

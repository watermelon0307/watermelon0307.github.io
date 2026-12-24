// 帳號安全、十天註銷、名片工坊的對抗式驗收：手上只有普通登入帳號，看不看得到、改不改得到、卡不卡得死、繞不繞得過。
// 每一段都是曾經真的做得到的事。只用本機臨時 PostgreSQL。
//   只跑其中幾段：node account-abuse.sql.test.mjs 暫停 名片
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { withRoomDatabase } from './rooms-postgres.mjs'

const J = JSON.stringify, nap = (ms) => new Promise((r) => setTimeout(r, ms)), only = process.argv.slice(2), bad = []
const dir = new URL('../../supabase/', import.meta.url), sql = (name) => readFile(new URL(name, dir), 'utf8')
// 好友系統之前的檔案由 withRoomDatabase 建好；帳務、創作者收益、跑團、電台、共同創作平常的測試不載，這裡照正式的順序一起載
const files = (await readdir(new URL('migrations/', dir))).sort().filter((f) => /^(20261202_warmth_billing|20261210_warmth_claim_limits|20261213_warmth_chat_quota|20261214_warmth_creator_market|20261229_warmth_forum|20261230_warmth_market|20270106_warmth_market_submissions|20270118_warmth_table|20270121_warmth_table_market|2027012[0234]_warmth_(air|play|festival|studio)|20270129_warmth_stage_cues|202702\d+_warmth_studio_\w+|2027\d+_warmth_air_\w+)\.sql$/.test(f) || (f > '20270401' && /^\d+_warmth_(link_[a-z_]+|account_closing)\.sql$/.test(f)))
await withRoomDatabase('20270401', async ({ db, connect: open, session: seat }) => {
  // 登入裝置與第二道驗證：平台的表，這裡放一份一樣的
  await db.query(`create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now(), refreshed_at timestamp, user_agent text, aal text, not_after timestamptz);
    create table auth.mfa_factors(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, status text)`)
  await db.query((await sql('sql/push.sql')).match(/-- 哪台裝置收通知\n[\s\S]*?(?=\n-- 排程密語)/)[0])
  for (const f of [...files, ...files.slice(-2)]) await db.query(await sql('migrations/' + f)).catch((e) => { throw Error(f + '：' + e.message) })
  let used = []
  const run = async (q, ...v) => (await db.query(q, v)).rows, one = async (q, ...v) => (await run(q, ...v))[0]?.v
  const session = async (p) => { const s = await seat(p); used.push(s.c); return s }
  const connect = async () => { const c = await open(); used.push(c); return c }
  const person = async (name) => { const uid = id(); await run('insert into auth.users(id,email) values ($1,$2)', uid, uid + '@test.invalid'); const { call, c } = await session({ uid }); return { ...(await call('hello', name)), call, uid, c, name } }
  const crew = async (...names) => { const out = []; for (const n of names) out.push(await person(n)); return out }
  const fails = (p, code, why = '') => assert.rejects(p, (e) => e.message.startsWith(code) || assert.fail(`${code} ← ${e.message} ${why}`))
  const step = async (name, fn) => {
    if (only.length && !only.some((x) => name.includes(x))) return
    try { await fn(); console.log('✓ ' + name) } catch (e) { bad.push(name); console.log('✗ ' + name + '\n    ' + String(e.stack || e.message).split('\n').slice(0, 16).join('\n    ')) }
    await Promise.all(used.map((c) => c.end())); used = []; await run('delete from public.warmth_link_rate')
  }
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const say = (p, room, text) => p.call('send', room, 'text', text)
  const put = async (p, room, app, kind, item, was) => (await p.call('mini_put', room, app, kind, was?.id ?? id(), J(item), was?.ver ?? null)).item
  const heard = async (p, room) => (await p.call('messages', room)).messages
  const hold = (p, level) => run('insert into public.warmth_link_holds(user_id, level, until) values ($1,$2, now() + interval \'3 days\')', p.id, level), lift = (p) => run('update public.warmth_link_holds set lifted_at = now() where user_id = $1', p.id)
  const minor = (p) => run(`insert into public.warmth_caps values ($1,'{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, p.uid)
  const close = (p) => one('select public.warmth_account_close($1) v', p.uid), keep = (p) => one('select public.warmth_account_keep($1) v', p.uid)
  const soon = (days) => new Date(Date.now() + days * 864e5).toISOString()

  await step('暫停發言：改舊的、換名字、換地方寫都不行', async () => {
    const [a, b, c, z, y] = await crew('被停的人', '朋友', '朋友二', '路人', '路人二'), bad_ = '罵人的話'
    const ab = await pal(a, b); await pal(a, c); await b.call('moment_allow', [a.id]); const g = (await a.call('group_create', '三個人', [b.id, c.id])).room
    const m = await say(a, ab, '早安'), m2 = await say(a, ab, '晚安'), post = await a.call('moment_post', J({ type: 'text', text: '今天的雲', see: 'friends' }))
    const theirs = await b.call('moment_post', J({ type: 'text', text: '朋友的動態', see: 'friends' })), said = await a.call('moment_say', theirs.id, '好看')
    const card = id(); await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '阿落' }] }), null)
    const note = await put(a, g, 'notes', 'page', { title: '筆記', body: '原本' }), task = await put(b, g, 'todo', 'task', { title: '倒垃圾' }), poll = await put(b, g, 'poll', 'poll', { title: '吃什麼', data: { options: [{ t: '飯' }, { t: '麵' }] } })
    const news = id(); await a.call('notice_save', g, news, J({ title: '公告', body: '原本' }))
    await a.call('box', J({ live: true, title: '來問我', who: 'friends' })); await b.call('ask_send', J({ user: a.id, text: '你好嗎', key: id() }))
    await run("update public.warmth_link_asks set show_at = now() - interval '1 minute'"); const ask = await one('select id v from public.warmth_link_asks where owner = $1', a.id)
    await a.call('request', z.code, '你好'); await a.call('profile_set', null, null, '原本的簽名')
    const party = await z.call('party_create', 'classic'); await a.call('party_join', party.code)
    await hold(a, 'mute')
    const tries = {
      改舊訊息: () => a.call('manage', m.id, 'edit', bad_), 簽名: () => a.call('profile_set', null, null, bad_), 暱稱: () => a.call('profile_set', bad_), 心情: () => a.call('mood', J({ key: 'custom', text: bad_, emoji: '😡', minutes: 60 })),
      改名片: () => a.call('card_save', card, J({ data: [{ k: 'name', v: bad_ }] }), null), 名片標題: () => a.call('card_save', card, J({ title: bad_ }), null), 新名片: () => a.call('card_save', id(), J({ purpose: 'daily', title: '新', see: 'public', data: [{ k: 'name', v: bad_ }] }), null),
      名片排版: () => a.call('card_save', card, J({ look: { theme: 'mist', layout: [{ t: 'txt', i: 'a1', x: 1, y: 1, w: 90, tx: bad_ }] } }), null), 名片上的字: () => a.call('card_save', card, J({ look: { theme: 'mist', layout: [{ t: 'txt', i: 'a1', x: 1, y: 1, w: 90, tx: 'You are SO annoying' }] } }), null),
      筆記: () => put(a, g, 'notes', 'page', { title: bad_, body: bad_ }, note), 只改內文: () => put(a, g, 'notes', 'page', { body: '原本 ' + bad_ }, note), 別人的待辦: () => put(a, g, 'todo', 'task', { title: bad_ }, task),
      動態: () => a.call('moment_edit', post.id, J({ text: bad_ })), 留言: () => a.call('moment_say', theirs.id, bad_), 回答提問: () => a.call('ask_answer', ask, bad_, 'back'),
      公告: () => a.call('notice_save', g, news, J({ title: bad_, body: bad_ })), 群名: () => a.call('room_update', g, J({ name: bad_ })), 開新群: () => a.call('group_create', bad_, [b.id]), 群介紹: () => a.call('group_set', g, J({ about: bad_ })), 群暱稱: () => a.call('room_update', g, J({ nick: bad_ })),
      頻道: () => a.call('chan_save', g, null, J({ name: bad_, chan: 'text' })), 身分組: () => a.call('role_save', g, null, J({ name: bad_, rights: [] })), 共同暱稱: () => a.call('pair_nick', b.id, 'offer', bad_), 紀念日: () => a.call('day', b.id, 'save', null, J({ title: bad_, day: '2026-01-01', shared: true })),
      提問箱: () => a.call('box', J({ title: bad_ })), 配對: () => a.call('match_set', J({ kinds: ['anime'], lines: { anime: bad_ } }), true), 角色名: () => a.call('guest_set', g, bad_),
      主題: () => a.call('theme_save', id(), bad_, bad_, 'all', J({ frame: { src: 'sweet-9-2' }, bg: { k: 'wall', id: 'rain' } })), 遞名片: () => a.call('card_swap', 'offer', null, b.id, card, bad_), 問卷: () => a.call('card_sheet_save', id(), bad_, J([{ id: 'q1', q: bad_ }])), 最近在看: () => a.call('card_now', J([{ c: 'anime', t: bad_ }])),
      派對聊天: () => a.call('party_say', party.room, bad_), 訊息: () => say(a, ab, bad_)
    }
    const through = []
    for (const [k, f] of Object.entries(tries)) { const why = await f().then(() => '通過', (e) => e.message); if (!why.startsWith('LINK_HELD: 暫停發言中')) through.push(k + '：' + why) }
    assert.deepEqual(through, [])
    const seen = async (p) => J([await p.call('messages', ab).catch(() => ''), await p.call('messages', g).catch(() => ''), await p.call('contacts'), await p.call('moments'), await p.call('card', card)]); assert.ok(!(await seen(b)).includes(bad_), '朋友什麼都沒看到')
    await a.call('apply', z.id, bad_).catch(() => {}); await a.call('request', z.code, bad_).catch(() => {}); assert.ok(!J(await z.call('requests')).includes(bad_), '還在等的申請，附的話也換不掉')
    // 不是發言的都照常：看、收回、刪除、清掉、勾完成、投票、按讚、退出、通過別人的申請
    await a.call('recall', m.id); await a.call('moment_unsay', said.id); await a.call('profile_set', null, null, ''); await put(a, g, 'todo', 'task', { state: 'done' }, task); await a.call('mini_mark', poll.id, 'vote', J({ o: [0] })); await a.call('moment_like', theirs.id)
    await a.call('card_save', card, J({ see: 'friends' }), null); await a.call('mini_drop', note.id, false); await a.call('moment_drop', post.id); await a.call('card_drop', card); await a.call('room_update', g, J({ muted: true }))
    await pal(y, a); await a.call('leave', g); assert.ok(await heard(a, ab));
    // 期限到了就恢復，不用做什麼
    await run("update public.warmth_link_holds set until = now() - interval '1 minute' where user_id = $1", a.id); await say(a, ab, '我回來了'); await a.call('manage', m2.id, 'edit', '晚安喔'); await a.call('profile_set', null, null, '新的簽名')
  })

  await step('暫停發言：不能連累別人', async () => {
    const [a, b, c] = await crew('被停的人', '朋友', '群友'), ab = await pal(a, b); await pal(a, c); const g = (await a.call('group_create', '群', [b.id, c.id])).room
    const t = await put(a, ab, 'todo', 'task', { title: '倒垃圾', due: soon(2), data: { repeat: 'week', tz: 'Asia/Taipei' } }), t2 = await put(a, ab, 'todo', 'task', { title: '澆花', due: soon(2), data: { repeat: 'week', tz: 'Asia/Taipei' } })
    const film = await put(a, g, 'poll', 'poll', { title: '看哪一部', data: { options: [{ t: '甲片' }, { t: '乙片' }], club: { at: soon(3), len: 90, tz: 'Asia/Taipei', place: '我家' } } })
    await b.call('mini_mark', film.id, 'vote', J({ o: [0] })); await hold(a, 'mute')
    const next = async (title) => (await b.call('mini', ab, 'todo', 0)).items.filter((x) => x.title === title && !x.state && !x.gone).length
    assert.equal((await put(b, ab, 'todo', 'task', { state: 'done' }, t)).state, 'done', '朋友做完他出的重複待辦'); assert.equal(await next('倒垃圾'), 1, '下一次照樣排好')
    assert.equal((await put(a, ab, 'todo', 'task', { state: 'done' }, t2)).state, 'done', '他自己也勾得了'); assert.equal(await next('澆花'), 1)
    await run('set session_replication_role = replica'); await run(`update public.warmth_mini_items set data = jsonb_set(data, '{until}', to_jsonb(to_char(now() at time zone 'utc' - interval '1 minute', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))) where id = $1`, film.id); await run('set session_replication_role = default')
    await run('select public.warmth_link__cal_sweep()'); assert.equal((await b.call('mini_get', [film.id])).items[0].state, 'closed', '他開的投票照樣會結算')
    assert.ok((await b.call('mini', g, 'calendar', 0)).items.some((x) => x.title === '一起看《甲片》'))
  })

  await step('暫停與停用：排好的訊息、自動化不能替他說話', async () => {
    for (const level of ['mute', 'stop']) {
      const [a, b, c] = await crew('被停的人', '朋友', '別的人'), ab = await pal(a, b), bc = await pal(b, c); const g = (await a.call('group_create', '群', [b.id])).room
      const mine = id(), other = id(); await a.call('later_set', mine, ab, '排好的罵人話', new Date(Date.now() + 9e5).toISOString()); await b.call('later_set', other, bc, '記得帶傘', new Date(Date.now() + 9e5).toISOString())
      const rule = (w, then) => put(a, g, 'flow', 'rule', { title: '規則', data: { when: { t: 'word', w }, then } })
      await rule('聚餐', { t: 'say', text: '自動罵人' }); await rule('公告', { t: 'news', text: '自動公告罵人' }); await rule('活動', { t: 'event', text: '自動活動罵人', days: 3, at: '19:00' }); await rule('要做', { t: 'todo', text: '自動待辦罵人', days: 1 })
      await hold(a, level); await run("update public.warmth_link_later set due = now() - interval '1 minute', run_at = now() - interval '1 minute'"); await run('select public.warmth_link__chat_tick()')
      assert.ok(!J(await heard(b, ab)).includes('排好的罵人話'), level + '：排好的不送'); assert.ok(J(await heard(c, bc)).includes('記得帶傘'), '別人排好的照樣送到')
      for (const w of ['今天聚餐', '看公告', '辦活動', '要做事']) await say(b, g, w)
      const all = J([await heard(b, g), await b.call('mini', g, 'calendar', 0), await b.call('mini', g, 'todo', 0), await b.call('notices', g).catch(() => ''), await run('select title from public.warmth_group_news where room_id = $1', g)])
      assert.ok(!/自動(罵人|公告罵人|活動罵人|待辦罵人)/.test(all), level + '：' + all.match(/.{60}自動(罵人|公告|活動|待辦).{20}/)?.[0]); assert.ok(all.includes('今天聚餐') && all.includes('要做事'), '別人的話照樣送出')
      const log = J(await b.call('mini', g, 'flow', 0)); assert.ok(!/暫停發言|停用|月 \d+ 日/.test(log), '自動化紀錄不說他被處分：' + log.match(/.{30}(暫停發言|停用).{30}/)?.[0])
      await lift(a); await say(b, g, '再約聚餐'); assert.ok(J(await heard(b, g)).includes('自動罵人'), '解除之後照常')
    }
  })

  await step('暫停發言：電台、跑團、共同創作也算說話', async () => {
    const [a, b] = await crew('被停的人', '朋友'), ab = await pal(a, b); assert.ok(ab); const g = (await b.call('group_create', '群', [a.id])).room, mine = (await a.call('group_create', '我的群', [b.id])).room, bad_ = '罵人的話', through = []
    const air = await b.call('air_create', g, id(), '晚安電台', 'radio', null); const st = await b.call('air_state', air.id, null, null); await b.call('air_action', air.id, id(), 'open', '{}', st.edition)
    await a.call('air_action', air.id, id(), 'chat', J({ text: '好聽' }), null)
    const doc = { format: 'warmth.text/1', lines: ['兩人遠行。', '', '走過月亮橋。'] }, work = await a.call('studio_offer', a.id, b.id, 'text', '海岸原稿', J(doc), id(), true)
    const story = (({ clean, LIST }) => clean(LIST[0]).mod)(createRequire(import.meta.url)('../../os/trpg-modules.js')), table = (await b.call('table_create', id(), '雨夜讀書會', 'warmth', J(story))).game
    const turn = async (p, act, body = {}) => p.call('table_change', table, await one('select rev v from warmth_table_private.games where id = $1', table), id(), act, J(body)); await turn(b, 'invite', { pid: a.id }); await turn(a, 'join'); await turn(a, 'say', { text: '我準備好了' })
    await hold(a, 'mute')
    for (const [k, f] of Object.entries({
      跑團說話: () => turn(a, 'say', { text: bad_ }), 電台留言: () => a.call('air_action', air.id, id(), 'chat', J({ text: bad_ }), null), 電台提問: () => a.call('air_action', air.id, id(), 'question', J({ text: bad_ }), null), 開電台: () => a.call('air_create', mine, id(), bad_, 'radio', null),
      邀請共同創作: () => a.call('studio_offer', a.id, b.id, 'text', bad_, J({ ...doc, lines: [bad_] }), id(), true), 開跑團: () => a.call('table_create', id(), bad_, 'warmth', J(story))
    })) { const why = await f().then(() => '通過', (e) => e.message); if (!why.startsWith('LINK_HELD: 暫停發言中')) through.push(k + '：' + why) }
    assert.ok(work); assert.deepEqual(through, []); await turn(a, 'leave'); await a.call('air_action', air.id, id(), 'leave', '{}', null).catch((e) => { if (!/LINK_AIR_INPUT/.test(e.message)) throw e })
  })

  await step('註銷中：陌生人從哪裡都找不到，好友照舊', async () => {
    const [a, b, z, y, w] = await crew('要離開的人', '朋友', '路人', '路人二', '路人三'); await pal(a, b)
    const open = id(), link = id(); await a.call('card_save', open, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '阿落' }] }), null); await a.call('card_save', link, J({ purpose: 'creator', title: '工作', see: 'link', data: [{ k: 'name', v: '王小明' }] }), null)
    const code = (await a.call('cards')).cards.find((x) => x.id === link).code; await a.call('box', J({ live: true, title: '來問我', who: 'link' })); const box = (await a.call('box')).code
    const list = id(), t0 = Date.now(); await a.call('den_push', J([{ id: list, kind: 'anime', v: { title: '我的動漫' }, t: { title: t0 } }]), '[]'); const share = (await a.call('den_share', list, 'public', [], [], 'new')).list.code
    const theme = id(); await a.call('theme_save', theme, '雨天', '', 'all', J({ frame: { src: 'sweet-9-2' }, bg: { k: 'wall', id: 'rain' } }))
    const auto = (await a.call('invite_new', J({ title: '給大家', auto: true, uses: 1, hours: 24 }))).invites[0].code, ask = (await a.call('invite_new', J({ title: '要同意', auto: false, uses: 5, hours: 24 }))).invites.find((x) => x.code !== auto).code
    await w.call('lookup', 'invite', auto)   // 註銷之前就打開過名片
    const art = id(); await a.call('home_save', J({ lay: 'zine', cover: { k: 'drift', a: '#112233', b: '#445566' }, acc: '#5F7FB0', mods: [{ i: 'all1', t: 'text', w: 'f', see: 'all', d: { x: '主頁上的字' } }, { i: 'brd1', t: 'board', w: 'f', see: 'all', d: { who: 'met' } }] }), true, null); await a.call('work_save', art, J({ kind: 'art', title: '夕陽', own: 'orig', see: 'all' }))
    let nth = 0; const there = async (x) => { if (!(await x) || (await x).gone || (await x).none) throw Error('LINK_GONE') }
    const ways = (p) => ({
      公開名片: () => there(p.call('card', open)), 分享碼: () => there(p.call('card', null, code)), 用帳號看名片: () => there(p.call('card', null, null, a.id)), 名片摘要: () => there(p.call('card_brief', a.id)), 名片列表: async () => there((await p.call('card_list', a.id)).cards[0]),
      提問箱: () => p.call('box_of', a.id, box), 投稿: () => p.call('ask_send', J({ code: box, text: '你好' + '呀'.repeat(++nth), key: id() })), 公開坑單: () => there(p.call('den_open', list, null)), 坑單分享碼: () => there(p.call('den_open', null, share)), 坑單列表: async () => there((await p.call('den_of', a.id)).lists?.[0]),
      主題: () => p.call('theme', theme), 主題廣場: async () => { if (!(await p.call('themes', 'new', 0)).list.some((x) => x.id === theme)) throw Error('LINK_NOT_FOUND') }, 邀請碼: async () => { if (!(await p.call('lookup', 'invite', auto)).found) throw Error('LINK_NOT_FOUND') }, 要同意的邀請: async () => { if (!(await p.call('lookup', 'invite', ask)).found) throw Error('LINK_NOT_FOUND') },
      主頁: async () => { const r = await p.call('home', a.id); if (r.shut || !J(r).includes('主頁上的字')) throw Error('LINK_GONE') }, 主頁封面: async () => { if (!(await p.call('home_brief', a.id))?.set) throw Error('LINK_GONE') }, 作品牆: async () => { if (!(await p.call('works', a.id)).n) throw Error('LINK_GONE') }, 作品: () => there(p.call('work', art)), 主頁留言: () => p.call('wall_say', a.id, '路過')
    })
    const open_ = async (p) => { const out = []; for (const [k, f] of Object.entries(ways(p))) if (await f().then(() => true, (e) => { if (!/^LINK_(NOT_FOUND|GONE)/.test(e.message)) out.push(k + '：' + e.message); return false })) out.push(k); return out }
    const every = Object.keys(ways(z)); assert.deepEqual(await open_(z), every, '平常都看得到'); await run('delete from public.warmth_link_rate')
    await close(a); assert.deepEqual(await open_(z), [], '註銷中：陌生人'); assert.deepEqual(await open_(w), [], '註銷中：以前看過名片的人'); await run('delete from public.warmth_link_rate')
    assert.equal((await w.call('apply', a.id, '嗨', '{}')).state, 'not_found', '先前打開過邀請的人也不能加'); assert.equal((await y.call('apply', a.id, '嗨', '{}')).state, 'not_found')
    await fails(a.call('invite_new', J({ auto: true, uses: 1, hours: 24 })), 'LINK_HELD')
    const pals = ['公開名片', '用帳號看名片', '名片摘要', '名片列表', '提問箱', '公開坑單', '主題', '主頁', '主頁封面', '作品牆', '作品', '主頁留言']; const still = await open_(b); assert.deepEqual(pals.filter((k) => !still.includes(k)), [], '好友照樣看得到'); assert.ok((await a.call('cards')).cards.length === 2)
    await run('delete from public.warmth_link_rate'); await keep(a); { const now = await open_(z); assert.deepEqual([every.filter((k) => !now.includes(k)), now.filter((k) => !every.includes(k))], [[], []], '取消註銷就恢復') }
    // 被管理員設成「不公開」是同一件事
    await run('delete from public.warmth_link_rate'); await run('select public.warmth_link__quiet_set($1, \'hold\', true)', a.id); assert.deepEqual(await open_(z), [], '不公開：陌生人')
  })

  const Mod = (i, t, see, d = {}) => ({ i, t, w: 'f', see, d }), page = (p, ...mods) => p.call('home_save', J({ lay: 'mist', cover: { k: 'sky' }, mods }), true, null), calm = () => run('delete from public.warmth_link_rate')
  await step('主頁：檢舉再匯出，拿不到本來看不到的；整頁關起來，作品也跟著關', async () => {
    const [a, b, z, y] = await crew('主人', '好友', '路人', '路人二'); await pal(a, b); await a.call('card_save', id(), J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '主人' }] }), null)
    const L = [id(), id()], at = Date.now(); await a.call('den_push', J(L.map((x, i) => ({ id: x, kind: 'anime', v: { title: '清單' + i }, t: { title: at } }))), J(L.map((x) => ({ id: id(), list: x, key: 't:作品@anime', kt: at, v: { title: '作品', state: 'done' }, t: { title: at, state: at, list: at } })))); await a.call('den_share', L[0], 'public', [], [], null)
    await page(a, Mod('p1', 'text', 'all', { x: '公開字' }), Mod('s1', 'text', 'me', { x: '只有自己' }), Mod('f1', 'text', 'friends', { x: '只給好友' }), Mod('l1', 'lists', 'all', { l: L }))
    const out = async (p) => { await p.call('export'); return J((await p.call('export', 'safety')).reports) }
    await z.call('report_send', a.id, 'home', a.id, '其他', '怪怪的'); let t = await out(z); assert.ok(t.includes('怪怪的') && t.includes('公開字')); for (const w of ['只有自己', '只給好友', L[1]]) assert.ok(!t.includes(w), '路人匯出有「' + w + '」')
    await b.call('report_send', a.id, 'home', a.id, '其他', ''); t = await out(b); assert.ok(t.includes('只給好友') && !t.includes('只有自己'))
    t = J(await z.call('home', a.id)); assert.ok(t.includes('清單0') && !t.includes(L[1]), '挑了哪幾份、有幾份看不到，不說')
    const art = id(); await a.call('work_save', art, J({ kind: 'art', title: '夕陽', own: 'orig', see: 'all' })); assert.equal((await z.call('works', a.id)).n, 1)
    const shut = async (p) => { await calm(); assert.deepEqual(await p.call('works', a.id), { n: 0, l: [] }); assert.equal((await p.call('work', art)).gone, true); await fails(p.call('work_like', art, true), 'LINK_NOT_FOUND'); await fails(p.call('report_send', a.id, 'work', art, '其他', ''), 'LINK_NOT_FOUND'); await fails(p.call('report_send', a.id, 'home', a.id, '其他', ''), 'LINK_NOT_FOUND') }
    await a.call('home_see', 'friends'); await shut(y); assert.equal((await b.call('works', a.id)).n, 1); await a.call('home_see', 'me'); await shut(b); assert.equal((await a.call('works')).n, 1); await a.call('home_see', 'all'); assert.equal((await y.call('work', art)).title, '夕陽')
  })

  await step('主頁留言：封鎖的人寫的不會繼續掛著；暫停發言不能改用回覆；路人不能貼連結', async () => {
    const [a, b, bad, z] = await crew('主人', '好友', '寫難聽話的人', '路人'); await pal(a, b); await pal(a, bad); await a.call('card_save', id(), J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '主人' }] }), null); await page(a, Mod('bo', 'board', 'all', { who: 'met' }))
    const n = await b.call('wall_say', a.id, '你好'); await bad.call('wall_say', a.id, '難聽的話'); const see = async (p) => { const w = await p.call('wall', a.id, null), m = (await p.call('home', a.id)).doc.mods[0].x; assert.equal(m.n, w.l.length, '數量和清單要一樣'); assert.equal(m.l.length, w.l.length); return w.l.map((x) => x.text) }
    assert.deepEqual(await see(z), ['難聽的話', '你好']); await a.call('block', bad.id); for (const p of [a, b, z]) assert.deepEqual(await see(p), ['你好'], '主人封鎖之後，誰都不該再看到')
    await b.call('report_send', z.id, 'account', null, '騷擾', '', null, true); await z.call('wall_say', a.id, '路過'); assert.deepEqual(await see(b), ['你好'], '看的人封鎖的也不算進數量'); assert.deepEqual(await see(a), ['路過', '你好'])
    await fails(z.call('wall_say', a.id, '看這裡 https://evil.example/x'), 'LINK_SAFETY'); await b.call('wall_say', a.id, '好友可以貼 https://example.com/x')
    await hold(a, 'mute'); await fails(a.call('wall_back', n.id, '我照樣說話'), 'LINK_HELD'); await a.call('wall_drop', n.id); await lift(a); const k = await b.call('wall_say', a.id, '再一句'); await a.call('wall_back', k.id, '收到'); await hold(a, 'mute'); await fails(a.call('wall_back', k.id, '改成別的話'), 'LINK_HELD'); await a.call('wall_back', k.id, ''); await lift(a)
    // 封鎖之後：匯出不會一直告訴他，對方現在叫什麼
    await a.call('block', b.id); await a.call('profile_set', '換過的名字'); await b.call('export'); const t = J(await b.call('export', 'home')); assert.ok(t.includes('再一句'), '自己寫的還在'); assert.ok(!t.includes('換過的名字'))
  })

  await step('檢舉：誤會救得回來、該拿掉的真的拿掉；判過沒事的，同一批人不能再把它收起來', async () => {
    const [a, b, x, y, z, w] = await crew('主人', '好友', '檢舉甲', '檢舉乙', '檢舉丙', '路人'), ab = await pal(a, b), card = id(), art = id(), gift = id()
    await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '主人' }] }), null); await page(a, Mod('p1', 'text', 'all', { x: '公開字' }), Mod('bo', 'board', 'all', { who: 'met' })); await a.call('work_save', art, J({ kind: 'art', title: '夕陽', own: 'orig', see: 'all' })); const note = String((await b.call('wall_say', a.id, '你好')).id)
    const see = { work: async () => !(await w.call('work', art)).gone, guest: async () => (await w.call('wall', a.id, null)).l.length === 1, home: async () => !(await w.call('home', a.id)).shut, card: async () => { const c = await w.call('card', card); return !(c.gone || c.none) } }
    const ref = { home: a.id, work: art, guest: note, card, gift }, tell = (p, k) => (k === 'card' ? p.call('card_report', card, '不當內容', '') : p.call('report_send', k === 'guest' ? b.id : a.id, k, ref[k], '不當內容', ''))
    const wait = async (k) => (await one('select public.warmth_link_desk() v')).list.filter((d) => d.kind === k && d.ref === ref[k]), desk = async (k, act) => { const q = (await wait(k))[0]; await run('select public.warmth_link_desk_do($1,$2,$3)', q.src, q.id, J({ act })) }
    for (const k of Object.keys(see)) {
      await calm(); assert.equal(await see[k](), true, k); for (const p of [x, y, z]) await tell(p, k); assert.equal(await see[k](), false, k + '：三個人檢舉先收起來')
      await desk(k, 'keep'); assert.equal(await see[k](), true, k + '：判沒有違反要放回去'); for (const p of [x, y, z]) await tell(p, k); assert.equal(await see[k](), true, k + '：同一批人再按一次，不能又收起來'); assert.equal((await wait(k)).length, 3, '後台還是看得到')
      await desk(k, 'remove'); assert.equal(await see[k](), false, k + '：判違反就真的拿掉')
    }
    // 每一種可以檢舉的內容，後台都要有辦法處理：之後新增一種忘了加，這裡會先說
    const known = await one("select pg_get_functiondef('public.warmth_link__take(text,text,boolean,uuid)'::regprocedure) v"); for (const k of await one("select jsonb_agg(split_part(proname, 'reported_', 2)) v from pg_proc where pronamespace = 'public'::regnamespace and starts_with(proname, 'warmth_link__reported_')")) assert.ok(known.includes("p_kind = '" + k + "'"), '後台不會處理「' + k + '」')
    const mail = (await a.call('standing')).letters.map((l) => l.title); assert.deepEqual([mail.includes('主頁已移除'), mail.includes('作品已移除'), mail.filter((t) => t.startsWith('帳號'))], [true, true, []]); assert.equal((await b.call('standing')).letters[0].title, '主頁留言已移除')
    // 塞滿自訂樣式、前面放一大段沒事的字，後台還是看得到難聽的那一句和連結
    const c = (await crew('愛鑽漏洞的人'))[0], long = id(), face = id(); await c.call('card_save', face, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '我' }, ...['about', 'job', 'voice', 'hours'].map((k) => ({ k, v: '說明'.repeat(400) })), { k: 'line', v: '名片上難聽的話' }] }), null); await calm()
    await c.call('home_save', J({ lay: 'mist', cover: { k: 'sky' }, css: ['card', 'cover', 'name', 'roman', 'at', 'line', 'bio', 'tag', 'avatar', 'title', 'block', 'facts'].map((k) => ({ s: k, fs: 12, fw: 400, ls: 1, lh: 1.5, fg: '#112233', bg: '#445566', br: 4, pd: 3, op: 0.9 })), mods: [Mod('t0', 'text', 'all', { x: '你好'.repeat(600) }), Mod('t1', 'text', 'all', { x: '很難聽的話' })] }), true, null); await c.call('work_save', long, J({ kind: 'art', title: '作品', body: '說明'.repeat(1000), link: 'https://bad.example/x', own: 'orig', see: 'all' }))
    Object.assign(ref, { home: c.id, work: long, card: face }); await w.call('card_report', face, '不當內容', ''); assert.ok((await wait('card'))[0].evidence.text.includes('名片上難聽的話')); await w.call('report_send', c.id, 'home', c.id, '不當內容', ''); await w.call('report_send', c.id, 'work', long, '不當內容', ''); assert.ok((await wait('home'))[0].evidence.text.includes('很難聽的話')); assert.ok((await wait('work'))[0].evidence.text.includes('bad.example'))
    // 禮物：只拿掉被檢舉的那一句
    await calm(); await a.call('send', ab, 'card', '', J({ card: { t: 'gift', id: gift, kind: 'star', note: '難聽的話' } })); await b.call('gift_open', gift); await b.call('gift_thank', gift, '謝謝'); await b.call('report_send', a.id, 'gift', gift, '騷擾', ''); await desk('gift', 'remove'); const g = (await b.call('gift_look', '{' + gift + '}'))[0]; assert.deepEqual([g.note, g.thanks], ['', '謝謝'])
  })

  await step('主頁：一次送幾千筆、送怪數字，不能讓資料庫算上好幾秒或整頁打不開', async () => {
    const [a] = await crew('壞人'), real = (await a.call('badges')).list.map((x) => x.id)[0], fake = Array.from({ length: 6000 }, (_, i) => 'x-' + i.toString(36).replace(/[0-9]/g, 'q')), at = Date.now()
    await page(a, Mod('b1', 'badges', 'all', { l: [real, ...fake] })); assert.ok(Date.now() - at < 2500, '花了 ' + (Date.now() - at) + ' 毫秒'); assert.deepEqual((await a.call('home')).doc.mods[0].d.l, [real]); await fails(page(a, Mod('t1', 'text', 'all', { x: '字'.repeat(70000) })), 'LINK_TOO_BIG')
    await a.call('work_save', id(), J({ kind: 'art', title: '夕陽', own: 'orig', see: 'all' })); for (const n of [1.5, 1e21, -1]) { await page(a, Mod('w1', 'works', 'all', { n })); assert.equal((await a.call('home')).doc.mods[0].x.n, 1, '存得進去就要打得開') }
  })

  await step('註銷中：改過的隱私設定，取消之後照本人最後的選擇', async () => {
    const [a] = await crew('要離開的人'); await a.call('privacy', J({ requests: true, searchable: true })); await close(a)
    const r = await a.call('privacy', J({ requests: false })); assert.equal(r.requests, false); await keep(a)
    const after = await a.call('privacy'); assert.deepEqual([after.requests, after.searchable], [false, true], '關掉的不會自己打開')
    await close(a); assert.deepEqual([(await one('select requests_on v from public.warmth_link_profiles where id = $1', a.id)), (await one('select searchable v from public.warmth_link_profiles where id = $1', a.id))], [false, false], '等待期間對外都是關的')
    const on = await a.call('privacy', J({ requests: true, searchable: false })); assert.deepEqual([on.requests, on.searchable], [true, false], '畫面顯示的是自己的選擇'); assert.equal(await one('select requests_on v from public.warmth_link_profiles where id = $1', a.id), false, '還是找不到')
    await keep(a); const last = await a.call('privacy'); assert.deepEqual([last.requests, last.searchable], [true, false])
  })

  await step('註銷：反覆提出再取消，不能拿來洗好友的聊天', async () => {
    const [a, b] = await crew('反覆的人', '朋友'), ab = await pal(a, b), before = (await heard(b, ab)).length; let last
    for (let i = 0; i < 8; i++) { last = await close(a); assert.equal((await keep(a)).ok, true, '取消永遠可以') }
    assert.ok((await heard(b, ab)).length - before <= 6, '洗出 ' + ((await heard(b, ab)).length - before) + ' 行'); assert.deepEqual([last.ok, last.reason], [false, 'often']); assert.equal((await a.call('contacts')).friends.length, 1)
    await run("update public.warmth_link_rate set at = at - interval '1 day'"); assert.equal((await close(a)).ok, true, '隔天可以再提'); const due = (await close(a)).due; assert.equal((await close(a)).due, due, '再按不會重算，也不算次數')
  })

  await step('註銷再註冊：領完新人禮才換掉信箱，原本那個還是算領過', async () => {
    const [a] = await crew('換信箱的人'), m = (k, c) => k + ':' + c.repeat(32); await one('select public.warmth_claim_guard($1,$2,$3,$4) v', 'welcome', a.uid, [m('d', 'a'), m('m', 'b'), m('p', 'c'), m('n', 'd')], '{"device":1,"network":3,"network_hours":24}')
    await close(a); await run("update public.warmth_account_closings set due_at = now() - interval '1 minute' where user_id = $1", a.uid)
    assert.equal((await one('select public.warmth_account_begin($1,$2) v', a.uid, [m('m', 'e')])).ok, true)   // 到期的時候，帳號上已經是別的信箱
    for (const x of [m('m', 'b'), m('p', 'c'), m('d', 'a'), m('m', 'e')]) assert.equal(await one('select public.warmth_gone_hit($1) v', [x]), true, '再註冊時認不出 ' + x.slice(0, 3)); assert.equal(await one('select public.warmth_gone_hit($1) v', [m('n', 'd')]), false, '同一個網路不算')
  })

  await step('到期清除：清不掉的帳號，不會把排在後面的人一直往後擠', async () => {
    const uids = [...Array(30)].map(() => id()), last = id(), hours = async (stuck) => {   // 每小時清一次：第幾個小時輪到最後那一位
      await run('delete from public.warmth_account_closings'); for (const u of stuck) await run("insert into public.warmth_account_closings(user_id, due_at) values ($1, now() - interval '2 days')", u); await run("insert into public.warmth_account_closings(user_id, due_at) values ($1, now() - interval '1 day')", last)
      for (let h = 1; h <= 60; h++) { if ((await one('select public.warmth_account_due() v')).includes(last)) return h; await run("update public.warmth_account_closings set tried_at = tried_at - interval '1 hour'") } return 99
    }
    for (const u of [...uids, last]) await run('insert into auth.users(id,email) values ($1,$2)', u, u + '@test.invalid')
    assert.equal(await hours([]), 1); assert.deepEqual([await hours(uids.slice(0, 5)), await hours(uids)], [2, 7], '前面每個人最多試一次，就輪到後面的人')
    const again = await one('select tries v from public.warmth_account_closings where user_id = $1', uids[0]); for (let h = 0; h < 12; h++) { await run("update public.warmth_account_closings set tried_at = tried_at - interval '1 hour'"); await one('select public.warmth_account_due() v') }
    assert.ok(await one('select tries v from public.warmth_account_closings where user_id = $1', uids[0]) > again, '沒清掉的之後還會再試'); await run('delete from public.warmth_account_closings')
  })

  await step('註銷與傳訊息同時發生，不會互相卡死', async () => {
    for (const k of [0, 1]) {   // 0＝自己另一台裝置正在傳，1＝好友正在傳
      const two = await crew('要離開的人' + k, '朋友' + k), [a, b] = two, ab = await pal(a, b), x = await connect(), y = await connect(); await x.query("select set_config('request.jwt.claim.sub',$1,false)", [two[k].uid])
      for (const what of ['close', 'keep']) {   // 傳訊息的前兩步是先鎖自己、再鎖聊天室：停在這裡，讓註銷插進來
        await x.query('begin'); await x.query('select pg_advisory_xact_lock(hashtextextended($1::text, 1))', [two[k].id]); await x.query('select 1 from public.warmth_link_rooms where id = $1 for update', [ab])
        const shut = y.query('select public.warmth_account_' + what + '($1) v', [a.uid]).then(() => 'ok', (e) => e.message); await nap(300)
        const sent = await x.query("select public.warmth_link_send($1,'text','還在打字')", [ab]).then(() => 'ok', (e) => e.message); await x.query('commit').catch(() => {}); assert.deepEqual([sent, await shut], ['ok', 'ok'], (k ? '好友在傳：' : '自己在傳：') + what)
      }
    }
  })

  await step('群主交接：不會交給停用、不公開、註銷中的人，未成年不會接到開放加入的群', async () => {
    const [a, stop, hide, going, kid, ok_] = await crew('群主', '停用的人', '不公開的人', '註銷中的人', '未成年', '正常的人'), all = [stop, hide, going, kid, ok_]; for (const x of all) await pal(a, x)
    const mk = async (...who) => { const g = (await a.call('group_create', '群', [who[0].id])).room; for (const w of who.slice(1)) await a.call('invite', g, [w.id]); return g }
    const boss = (g) => one('select p.nickname v from public.warmth_link_rooms r join public.warmth_link_profiles p on p.id = r.owner_id where r.id = $1', g), g1 = await mk(...all), g2 = await mk(...all), g3 = await mk(...all), g4 = await mk(stop, kid), g5 = await mk(kid)
    for (const g of [g1, g2]) await a.call('group_set', g, J({ enter: 'apply' })); await a.call('group_set', g5, J({ enter: 'apply' }))
    await hold(stop, 'stop'); await hold(hide, 'hide'); await run("select public.warmth_link__quiet_set($1, 'hold', true)", hide.id); await run("select public.warmth_link__quiet_set($1, 'hold', true)", stop.id); await close(going); await minor(kid)
    const why = []; for (const x of [stop, hide, going, kid]) await a.call('owner_set', g1, x.id).then(() => why.push('交給' + x.name + '成功'), (e) => why.push(e.message)); assert.equal(new Set(why).size, 1, '說法都一樣，看不出是哪一種：' + J(why)); assert.ok(why[0].startsWith('LINK_FORBIDDEN'), why[0]); assert.equal(await boss(g1), '群主')
    await a.call('leave', g1); assert.equal(await boss(g1), '正常的人', '群主退出')
    await a.call('owner_set', g3, kid.id); assert.equal(await boss(g3), '未成年', '只能邀請的群，未成年照樣可以當群主')
    await run('delete from auth.users where id = $1', a.uid); assert.equal(await boss(g2), '正常的人', '群主的帳號刪除'); assert.equal(await boss(g4), '未成年')
    assert.equal(await boss(g5), '未成年', '只剩未成年：還是要有人接'); assert.equal(await one('select enter v from public.warmth_groups where room_id = $1', g5), 'invite', '接手之後改成只能邀請')
  })

  await step('登出別的裝置：那台不再收到通知，這台照常', async () => {
    const [a, b] = await crew('有三台裝置的人', '別人'), pc = 'Mozilla/5.0 (Windows NT 10.0) Chrome/', phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari/'
    const login = async (p, ua, device) => { const sid = id(), s = await session(p); await run('insert into auth.sessions(id,user_id,user_agent,aal) values ($1,$2,$3,$4)', sid, p.uid, ua, 'aal1'); await s.c.query("select set_config('request.jwt.claims',$1,false)", [J({ sub: p.uid, session_id: sid, aal: 'aal1' })])
      if (device) await run('insert into public.warmth_push_subs(user_id,device_id,endpoint,p256dh,auth,ua,session_id) values ($1,$2,$3,$4,$5,$6,$7)', p.uid, device, 'https://push.test/' + device, 'k', 'a', ua.slice(0, 200), sid); return { ...s, sid } }
    const subs = async (p) => (await run('select device_id v from public.warmth_push_subs where user_id = $1 order by 1', p.uid)).map((x) => x.v)
    // 以前開的通知沒有記是哪一次登入
    const first = await login(a, pc + '130', null), sold = await login(a, phone + '17', null); await run("insert into public.warmth_push_subs(user_id,device_id,endpoint,p256dh,auth,ua) values ($1,'a-sold','https://push.test/sold','k','a',$2)", a.uid, phone + '17')
    await first.call('device_drop', sold.sid, ''); assert.deepEqual(await subs(a), [], '賣掉的手機還在收通知')
    const here = await login(a, pc + '130', null), lost = await login(a, phone + '18', 'a-lost'), old = await login(a, pc + '120', 'a-old'); await login(b, phone + '18', 'b-phone')
    // 這台沒有開通知（裝置編號是空的）
    await here.call('device_drop', lost.sid, ''); assert.deepEqual(await subs(a), ['a-old'], '遺失的手機'); await fails(lost.call('contacts'), 'LINK_AUTH', '手上的登入也失效')
    // 登出之後瀏覽器更新過，記下的樣子跟現在不一樣
    await run('update auth.sessions set user_agent = $2 where id = $1', old.sid, pc + '131'); await here.call('device_drop', old.sid, ''); assert.deepEqual(await subs(a), [], '換過版本也認得')
    const keep_ = await login(a, pc + '130', 'a-here'), other = await login(a, phone + '18', 'a-other'); await login(a, pc + '130', 'a-same')
    await keep_.call('device_drop', other.sid, 'a-here'); assert.deepEqual(await subs(a), ['a-here', 'a-same'], '只動那一台'); await keep_.call('device_drop', null, 'a-here'); assert.deepEqual(await subs(a), ['a-here']); assert.deepEqual(await subs(b), ['b-phone'], '別人的不受影響')
    // 舊資料沒有記登入編號：用裝置的樣子認
    await run("update public.warmth_push_subs set session_id = null where device_id = 'a-here'"); const again = await login(a, phone + '18', 'a-new'); await again.call('device_drop', null, ''); assert.deepEqual(await subs(a), ['a-new'], '這台有開通知時，就算沒帶編號也留著')
  })

  await step('兩步驟驗證：只有密碼、或已經被登出，碰不到收益、提現與帳務', async () => {
    const [a] = await crew('創作者'); await run('insert into public.warmth_creators(user_id) values ($1)', a.uid); await run("insert into public.warmth_creator_ledger(creator_id,kind,amount_fen,available_at) values ($1,'adjust',20000, now() - interval '1 day')", a.uid)
    await run("insert into auth.mfa_factors values ($1,$2,'verified')", id(), a.uid); const tables = ['warmth_orders', 'warmth_coin_tx', 'warmth_wallets', 'warmth_usage', 'warmth_creators', 'warmth_creator_ledger', 'warmth_creator_withdrawals', 'warmth_market_orders', 'warmth_market_refunds', 'warmth_feedback']
    for (const t of [...tables, 'warmth_members', 'warmth_caps']) await run(`grant select on public.${t} to authenticated`)
    const login = async (aal, live = true) => { const sid = id(), s = await session(a); if (live) await run('insert into auth.sessions(id,user_id,aal) values ($1,$2,$3)', sid, a.uid, aal); await s.c.query("select set_config('request.jwt.claims',$1,false)", [J({ sub: a.uid, session_id: sid, aal, role: 'authenticated' })]); return s.c }
    const rows = async (c, t) => (await c.query(`select count(*)::int n from public.${t}`)).rows[0].n
    for (const [name, c] of [['只有密碼', await login('aal1')], ['已被登出', await login('aal2', false)]]) {
      await fails(c.query('select public.warmth_creator_summary()'), 'MARKET_AUTH', name + '看收益'); await fails(c.query('select public.warmth_creator_withdraw(6000)'), 'MARKET_AUTH', name + '提現')
      assert.equal(await one('select count(*)::int v from public.warmth_creator_withdrawals where creator_id = $1', a.uid), 0); for (const t of tables) assert.equal(await rows(c, t), 0, name + ' ' + t)
    }
    const c = await login('aal2'); assert.equal((await c.query('select public.warmth_creator_summary() v')).rows[0].v.balance.available_fen, 20000); assert.equal((await c.query('select public.warmth_creator_withdraw(6000) v')).rows[0].v.ok, true, '兩步都過了照常'); assert.equal(await rows(c, 'warmth_creator_ledger'), 2); assert.equal(await rows(c, 'warmth_creators'), 1)
    // 沒開兩步驟的人不受影響
    const [b] = await crew('一般人'); await run('insert into public.warmth_creators(user_id) values ($1)', b.uid); const s = await session(b), sid = id(); await run("insert into auth.sessions(id,user_id,aal) values ($1,$2,'aal1')", sid, b.uid); await s.c.query("select set_config('request.jwt.claims',$1,false)", [J({ sub: b.uid, session_id: sid, aal: 'aal1' })])
    assert.equal(await rows(s.c, 'warmth_creators'), 1); assert.ok((await s.c.query('select public.warmth_creator_summary() v')).rows[0].v.balance)
  })

  await step('匯出：檢舉過的名片，不會附上本來看不到的內容', async () => {
    const [a, z] = await crew('卡主', '路人'), card = id(), priv = id(), text = async (p) => { await p.call('export'); return J((await p.call('export', 'safety')).reports) }
    await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '阿落' }, { k: 'mbti', v: 'INFP', see: 'friends' }, { k: 'bounds', v: { text: '只有自己看的事' }, see: 'me' }, { k: 'birthday', v: { d: '1999-08-17', show: 'day' } }] }), null)
    await a.call('card_save', priv, J({ purpose: 'custom', title: '不公開的卡', see: 'private', data: [{ k: 'name', v: '不公開' }, { k: 'about', v: '真的只有自己' }] }), null)
    await z.call('card_report', card, '其他', '看起來怪怪的'); await z.call('card_report', priv, '其他', '').catch((e) => { if (!e.message.startsWith('LINK_NOT_FOUND')) throw e })
    const t = await text(z); assert.ok(t.includes('看起來怪怪的'), '自己寫的說明還在'); for (const w of ['INFP', '只有自己看的事', '1999', '真的只有自己', '不公開的卡']) assert.ok(!t.includes(w), '路人的匯出有「' + w + '」')
    const desk = J(await one("select jsonb_agg(evidence) v from public.warmth_link_reports where ref = $1", card)); assert.ok(desk.includes('阿落'), '後台還是有得看')
  })

  await step('匯出：派對還在猜的時候檢舉，拿不到答案', async () => {
    const [a, z, b, y] = await crew('主持', '猜的人', '朋友', '路人二'), text = async (p) => { await p.call('export'); return J((await p.call('export', 'safety')).reports) }
    const r = await a.call('party_create', 'guess', J({}), null, false); for (const p of [z, b, y]) { await p.call('party_join', r.code); await p.call('party_ready', r.room, true) }
    await a.call('party_start', r.room); const [turn] = await run('select n, drawers from public.warmth_link_party_turns where room = $1 order by n desc limit 1', r.room), seats = await run('select seat, pid from public.warmth_link_party_seats where room = $1', r.room), by = [a, z, b, y].find((p) => p.id === seats.find((x) => x.seat === turn.drawers[0]).pid), guess = [z, b, a].find((p) => p !== by)
    const c = await by.call('party_choices', r.room, turn.n, J([{ w: '摩天輪', cat: 'place', lv: 2 }])); assert.ok(c.choices.length); await by.call('party_choose', r.room, turn.n, 0)
    await guess.call('party_report', r.room, '不當的內容', turn.n); assert.ok(!(await text(guess)).includes('摩天輪'), '答案'); assert.equal(await one('select evidence v from public.warmth_link_party_reports where n is not null'), '摩天輪', '後台看得到')
  })

  await step('匯出：離開的群，只有自己寫的那一版', async () => {
    const [a, b, c] = await crew('群主', '被移出的人', '留下的人'); await pal(a, b); await pal(a, c); const g = (await a.call('group_create', '讀書會', [b.id, c.id])).room, g2 = (await a.call('group_create', '還在的群', [b.id, c.id])).room, mine = {}, still = {}
    const kinds = { 筆記: ['notes', 'page'], 願望: ['wish', 'wish'], 待辦: ['todo', 'task'], 活動: ['calendar', 'event', { due: soon(3), data: { tz: 'Asia/Taipei' } }], 相簿: ['album', 'album'], 回憶: ['memory', 'memory'], 投票: ['poll', 'poll', { data: { options: [{ t: '甲' }, { t: '乙' }] } }] }
    for (const [k, [app, kind, more]] of Object.entries(kinds)) { mine[k] = await put(b, g, app, kind, { title: '我寫的' + k, body: '原本', ...more }); still[k] = await put(b, g2, app, kind, { title: '還在的' + k, body: '原本', ...more }) }
    await a.call('remove', g, b.id); const by = []
    for (const [k, [app, kind]] of Object.entries(kinds)) { await put(c, g, app, kind, { title: '之後的秘密' + k, body: '之後的秘密內容' }, mine[k]).then(() => by.push(k), () => {}); await put(c, g2, app, kind, { title: '大家改過的' + k }, still[k]).catch(() => {}) }
    assert.ok(by.length >= 5, '別人改得到的：' + by); await b.call('export'); const parts = (await b.call('export')).parts, leak = [], out = {}
    for (const x of parts) { out[x] = J(await b.call('export', x)); if (out[x].includes('之後的秘密')) leak.push(x) } assert.deepEqual(leak, [])
    const all = Object.values(out).join(''), past = (await run('select app || kind k from public.warmth_mini_kinds where history')).map((x) => x.k); for (const k of Object.keys(kinds).filter((k) => !by.includes(k) || past.includes(kinds[k][0] + kinds[k][1]))) assert.ok(all.includes('我寫的' + k), '自己寫的那一版還在：' + k); assert.ok(by.some((k) => past.includes(kinds[k][0] + kinds[k][1]))); for (const k of by) assert.ok(all.includes('大家改過的' + k), '還在的群照樣匯出：' + k)
  })

  await step('匯出：斷開來往之後，對方後來換的名字、改的問卷名和群名不會跟著出來', async () => {
    const [a, b, c] = await crew('甲', '舊名字', '丙'), ab = await pal(a, b), sheet = id(), card = id(); await pal(b, c); await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'friends', data: [{ k: 'name', v: '甲' }] }), null)
    await a.call('card_swap', 'offer', null, b.id, card); await b.call('card_sheet_save', sheet, '舊問卷', J([{ id: 'aa', q: '一', a: '' }])); const m = await b.call('send', ab, 'card', '', J({ card: { t: 'asks', id: sheet } })); await a.call('card_sheet_fill', sheet, J({ aa: '好' }), m.id)
    const g = (await b.call('group_create', '舊群名', [c.id])).room; await b.call('group_set', g, J({ enter: 'apply' })); await a.call('join_apply', await one('select code v from public.warmth_groups where room_id = $1', g), '想加入')
    const all = async () => { await calm(); await a.call('export'); let t = ''; for (const p of ['add', 'cards', 'groups', 'friend', 'rooms', 'gifts', 'home']) t += J(await a.call('export', p)); return t }
    const was = await all(); for (const w of ['舊名字', '舊問卷', '舊群名']) assert.ok(was.includes(w), '來往時：' + w)
    await b.call('block', a.id); await b.call('profile_set', '換過的名字'); await b.call('card_sheet_save', sheet, '後來改的問卷', J([{ id: 'aa', q: '一', a: '' }])); await b.call('group_set', g, J({ enter: 'invite' })); await b.call('room_update', g, J({ name: '後來改的群' }))
    const now = await all(); for (const w of ['換過的名字', '後來改的問卷', '後來改的群']) assert.ok(!now.includes(w), w); assert.ok(now.includes('舊名字') && now.includes('想加入'), '自己的紀錄還在')
  })

  await step('名片：名字設成只給好友看，路人從哪裡都看不到', async () => {
    const [a, b, z] = await crew('暱稱', '朋友', '路人'); await pal(a, b); const card = id()
    await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '王小明本名', see: 'friends' }, { k: 'about', v: '你好' }] }), null)
    await z.call('card_keep', card, true); const out = J([await z.call('card', card), await z.call('card_brief', a.id), await z.call('card_kept'), await z.call('card_kept', J({ id: card })).catch(() => ''), await z.call('card', null, null, a.id)]); assert.ok(!out.includes('王小明本名'), out.match(/.{60}王小明本名/)?.[0]); assert.ok(out.includes('暱稱'))
    await b.call('card_keep', card, true); assert.ok(J(await b.call('card_brief', a.id)).includes('王小明本名'), '好友照樣看得到'); assert.ok(J(await b.call('card_kept')).includes('王小明本名'))
    await a.call('card_save', card, J({ data: [{ k: 'name', v: '王小明本名', see: 'me' }, { k: 'about', v: '你好' }] }), null); assert.ok(!J(await b.call('card_brief', a.id)).includes('王小明本名'), '改成只有自己看，好友也看不到'); assert.ok(J(await a.call('cards')).includes('王小明本名'))
  })

  await step('名片：刪掉的編號，別人不能拿去冒名', async () => {
    const [a, b, evil] = await crew('原主', '朋友', '冒名的人'), ab = await pal(a, b), card = id(); await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '原主' }] }), null)
    await a.call('send', ab, 'card', '', J({ card: { t: 'profile', id: card } })); await a.call('card_drop', card)
    await fails(evil.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '假的原主' }] }), null), 'LINK_NOT_FOUND'); assert.equal((await b.call('card', card)).gone, true)
    const kept = id(); await a.call('card_save', kept, J({ purpose: 'daily', title: '二', see: 'public', data: [{ k: 'name', v: '原主' }] }), null); await run('delete from auth.users where id = $1', a.uid)
    await fails(evil.call('card_save', kept, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '假的原主' }] }), null), 'LINK_NOT_FOUND', '帳號註銷之後也一樣')
    const own = id(); await evil.call('card_save', own, J({ purpose: 'daily', title: '自己的', data: [{ k: 'name', v: '我' }] }), null); await evil.call('card_drop', own); await evil.call('card_save', own, J({ purpose: 'daily', title: '自己的', data: [{ k: 'name', v: '我' }] }), null)
  })

  await step('名片：該寫字的地方塞一個物件，存不進去；正常的每一種欄位照舊', async () => {
    // 看名片的畫面把字直接放進網頁元素：物件會變成屬性，別人一打開就執行、蓋住整頁、去連站外的圖。畫面那一半在 tools/social-test/content.test.mjs
    const [a, z] = await crew('壞人', '路人'), pic = id(), snd = id(), evil = { onclick: 'top.__hit=1', style: { position: 'fixed', inset: '0' }, text: '點我' }, leak = []
    await a.call('media_put', pic, 'data:image/png;base64,iVBORw0KGgo=', J({ w: 10, h: 10 })); await a.call('media_put', snd, 'data:audio/webm;base64,GkXfo0AAAA==', J({ secs: 3 }))
    const seen = async (data, look = {}) => { const i = id(); try { await a.call('card_save', i, J({ purpose: 'anime', title: '日常', see: 'public', look, data }), null) } catch (e) { assert.ok(e.message.startsWith('LINK_BAD'), e.message); return '' } await run('delete from public.warmth_link_rate'); const got = J(await z.call('card', i)); await a.call('card_drop', i); return got }
    for (const k of 'name roman avatar at line tags about birthday mbti langs game bars works oshi pace hours bounds oc art song sign motto links job stats skills pix talk now hundred sheet resume games chars newone'.split(' '))
      for (const v of [evil, [{ t: evil }], [[evil]], { tags: [{ t: evil }], text: 'x' }, { img: evil, snd, text: evil }]) if (/onclick|inset/.test(await seen([{ k, v }]))) leak.push(k)
    for (const look of [{ bg: evil }, { bg: { img: evil } }, { frame: evil }, { opt: { foot: evil } }, { stickers: [{ t: evil }] }]) if (/onclick|inset/.test(await seen([{ k: 'name', v: '阿落' }], look))) leak.push(Object.keys(look)[0])
    assert.deepEqual([...new Set(leak)], [], '路人拿到的內容裡有物件的欄位')
    for (const k of ['name', 'roman', 'at', 'line']) for (const v of [['a'], { t: 'a' }]) assert.equal(await seen([{ k, v }]), '', k + ' 只收字')
    const good = { name: '阿落', roman: 'ARAKU', avatar: { img: pic }, tags: [{ t: '動漫', n: '說明' }, { t: '遊戲' }], about: '第一行\n第二行', birthday: { d: '1999-08-17', show: 'day' }, langs: [{ t: 'English', k: 'learn', s: 'B2' }], bars: [{ t: '動漫作品', v: 80, n: '說' }], works: [{ t: '作品', s: '原因', img: pic, r: 1.5 }], talk: { snd, secs: 8, wave: [0.1, 0.5], text: '嗨' }, bounds: { tags: [{ t: '年齡' }], text: '不聊' },
      pix: { hair: 'bob', hc: 2, acc: ['glasses'], sg: '1,2 3,4' }, now: { on: true, mood: true }, hundred: { on: true }, resume: [{ d: '2024-07', k: 'in', t: '入坑', s: '字' }], games: [{ t: '遊戲', s: '暱稱', sv: '亞服', r: '鑽石', h: '晚上' }], links: [{ t: 'pixiv', by: 'a', url: 'https://example.com/a' }], newone: ['x', 'y'] }
    const i = id(), look = { theme: 'mist', bg: { img: pic, dim: 20 }, frame: 'ring', opt: { foot: 'HELLO', qr: true } }; await a.call('card_save', i, J({ purpose: 'anime', title: '日常', see: 'public', look, data: Object.entries(good).map(([k, v]) => ({ k, v })) }), null)
    const c = await a.call('card', i); assert.deepEqual(Object.fromEntries(c.data.map((x) => [x.k, x.v])), good); assert.deepEqual(c.look, look)
  })

  await step('名片：外觀放太多東西，說得出原因', async () => {
    const [a] = await crew('愛裝飾的人'), card = id(); await a.call('card_save', card, J({ purpose: 'daily', title: '日常', data: [{ k: 'name', v: '阿落' }] }), null)
    const layout = Array.from({ length: 40 }, (_, i) => ({ t: 'txt', i: 'a' + i, x: 1, y: i, w: 90, tx: '很長的字'.repeat(30) })), wide = { note: '很長的字'.repeat(150) }
    const why = await a.call('card_save', card, J({ look: { theme: 'mist', layout, bg: wide, opt: wide } }), 1).then(() => '存進去了', (e) => e.message); assert.ok(why.startsWith('LINK_TOO_BIG'), why); await a.call('card_save', card, J({ look: { theme: 'mist', layout } }), 1)
  })

  // ===== 以下是接手的人補的：換寫法、換地方、修正本身帶出來的 =====
  let shot = 0; const png = () => 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a' + '00'.repeat(20) + (++shot).toString(16).padStart(4, '0'), 'hex').toString('base64')
  const pic = async (p) => { const m = id(); await p.call('media_put', m, png(), '{"w":100,"h":100}'); return m }, blob = async (p, room) => { const m = id(); await p.call('mini_blob_put', room, m, png(), '照片'); return m }
  // 一批動作：回報「該擋的沒擋」和「不該擋的被擋」
  const sort = async (no, yes) => {
    const wrong = []; await calm()
    for (const [name, go] of Object.entries(no)) await go().then(() => wrong.push(name + '：做到了'), (e) => { if (!e.message.startsWith('LINK_HELD: 暫停發言中')) wrong.push(name + '：' + e.message) })
    for (const [name, go] of Object.entries(yes)) await go().catch((e) => wrong.push(name + '：不該擋，' + e.message)); assert.deepEqual(wrong, [])
  }

  await step('暫停發言：換一張圖也是說話；拿掉圖、換成沒有圖的照常', async () => {
    const [a, b, c] = await crew('愛貼圖的人', '朋友', '朋友二'), ab = await pal(a, b); await pal(a, c); await a.call('moment_allow', [b.id]); const g = (await a.call('group_create', '照片群', [b.id, c.id])).room, old = await pic(a), old2 = await pic(a), in1 = await blob(a, ab), w = id(), card = id(), topic = id(), reply = id()
    const post = (await a.call('moment_post', J({ type: 'image', text: '今天', media: [old, old2], see: 'friends' }))).id, W = (o) => a.call('work_save', w, J({ title: '作品', kind: 'art', media: [old], see: 'all', own: 'orig', ...o })), C = (img) => a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '阿甲' }, ...(img ? [{ k: 'avatar', v: { img } }] : [])] }), null)
    await W({}); await C(old); await page(a, Mod('aa1', 'about', 'all')); const day = await put(a, ab, 'memory', 'memory', { title: '那天', data: { day: '2026-12-01', pics: [in1] } }), fo = (await a.call('chan_save', g, null, J({ chan: 'forum', name: '論壇' }))).id, T = (photos) => a.call('forum_save', fo, topic, J({ title: '主題', body: '內容', photos })), R = (photos) => a.call('forum_say', topic, reply, '回覆', photos, null)
    await T([old]); await R([old]); await hold(a, 'mute'); const fresh = await pic(a), in2 = await blob(a, ab)
    await sort({
      動態: () => a.call('moment_edit', post, J({ media: [old, fresh] })), 作品: () => W({ media: [fresh] }), 名片: () => C(fresh), 主頁封面: () => a.call('home_cover', J({ k: 'img', img: fresh })), 回憶: () => put(a, ab, 'memory', 'memory', { title: '那天', data: { day: '2026-12-01', pics: [in1, in2] } }, day),
      群組主題: () => T([fresh]), 群組回覆: () => R([fresh]), 大頭貼: () => a.call('profile_set', null, png())
    }, {
      動態少一張: () => a.call('moment_edit', post, J({ media: [old] })), 作品沒有圖: () => W({ media: [] }), 名片沒有圖: () => C(null), 封面換顏色: () => a.call('home_cover', J({ k: 'drift', a: '#112233', b: '#AABBCC' })), 主題沒有圖: () => T([]), 回覆沒有圖: () => R([]), 作品記進度: () => W({ media: [], prog: { n: 3, of: 10 } })
    })
    await lift(a); await a.call('moment_edit', post, J({ media: [fresh] })); assert.deepEqual((await b.call('moment', post)).media.map((x) => x.id ?? x.m ?? x), [fresh], '解除之後照常')
  })

  await step('暫停發言：先存好、只給自己或少數人看的，不能這時候打開；收起來、縮小範圍照常', async () => {
    const [a, b, c, z] = await crew('先存好的人', '朋友', '朋友二', '路人'), bad_ = '先存好的壞話'; await pal(a, b); await pal(a, c); const post = async (see, see_ids = []) => { await calm(); return (await a.call('moment_post', J({ type: 'text', text: bad_, see, see_ids }))).id }, E = (m, o) => () => a.call('moment_edit', m, J(o))
    const [mine, one_, two, all_, but1, but2] = [await post('private'), await post('picked', [b.id]), await post('picked', [b.id, c.id]), await post('friends'), await post('except', [b.id, c.id]), await post('except', [c.id])]
    const card = async (see) => { const x = id(); await a.call('card_save', x, J({ purpose: 'daily', title: bad_, see, data: [{ k: 'name', v: '阿甲' }] }), null); return x }, C = (x, see) => () => a.call('card_save', x, J({ see }), null), [c1, c2, c3] = [await card('private'), await card('link'), await card('public')]
    const W = (x, see) => () => a.call('work_save', x, J({ title: bad_, kind: 'art', see, own: 'orig' })), [w1, w2] = [id(), id()]; await W(w1, 'me')(); await W(w2, 'all')(); const S = (x, on) => () => a.call('sticker_pack_save', x, bad_, on), [s1, s2] = [id(), id()]; await S(s1, false)(); await S(s2, true)()
    const look = J({ bg: { k: 'wall', id: 'rain' } }), H = (x, see) => () => a.call('theme_save', x, bad_, '', see, look), [h1, h2] = [id(), id()]; await H(h1, 'friends')(); await H(h2, 'all')(); await a.call('box', J({ live: false, title: bad_ })); const M = (...mods) => () => page(a, ...mods), t1 = (see) => Mod('t1', 'text', see, { x: bad_ }), t2 = (see) => Mod('t2', 'text', see, { x: '平常的字' })
    await M(t1('me'), t2('friends'))(); await hold(a, 'mute')
    const D = (x, shared) => a.call('day', b.id, 'save', x, J({ title: bad_, day: '2026-02-02', kind: 'day', shared })), day = (await D(null, false)).id
    await sort({
      動態自己到好友: E(mine, { see: 'friends' }), 動態一個人到好友: E(one_, { see: 'friends' }), 動態一個人到兩個人: E(one_, { see: 'picked', see_ids: [b.id, c.id] }), 動態好友到公開: E(all_, { see: 'public' }), 動態少排除一個: E(but1, { see: 'except', see_ids: [b.id] }), 名片打開: C(c1, 'public'), 名片連結到好友: C(c2, 'friends'), 作品打開: W(w1, 'all'), 表情包打開: S(s1, true), 主題到公開: H(h1, 'all'), 匿名箱打開: () => a.call('box', J({ live: true })),
      紀念日打開: () => D(day, true), 主頁那一塊打開: M(t1('friends'), t2('friends')), 主頁換編號打開: M(Mod('t9', 'text', 'all', { x: bad_ }), t2('friends')), 主頁好友到公開: M(t1('me'), t2('all'))
    }, {
      動態兩個人到一個人: E(two, { see: 'picked', see_ids: [b.id] }), 動態多排除一個: E(but2, { see: 'except', see_ids: [b.id, c.id] }), 動態收起來: E(all_, { see: 'private' }), 名片收起來: C(c3, 'private'), 作品收起來: W(w2, 'me'), 表情包停止分享: S(s2, false), 主題縮小: H(h2, 'friends'), 主頁自己看的那塊寫字: M(Mod('t1', 'text', 'me', { x: '自己的日記' }), t2('friends')), 整頁收起來: () => a.call('home_see', 'me')
    })
    await fails(a.call('home_see', 'all'), 'LINK_HELD', '整頁關著的時候寫好再打開'); assert.ok(!J([await z.call('home', a.id).catch((e) => e.message), await b.call('moments'), await b.call('home', a.id).catch((e) => e.message)]).includes('日記')); await lift(a); await a.call('home_see', 'all'); await E(mine, { see: 'friends' })()
  })

  await step('暫停發言：派對裡的 AI 名字、揭曉時的留言、共同剪接的片名和字幕也算；按表情、同意對方的版本照常', async () => {
    const [a, b, c] = await crew('愛鑽漏洞的人', '朋友', '朋友二'); await pal(a, b); const { room, code } = await a.call('party_create', 'classic'); for (const p of [b, c]) await p.call('party_join', code); const ai = (name) => ({ id: 'c1', name, persona: 'calm' })
    const { seat } = await a.call('party_ai_add', room, J(ai('小夏')))
    const work = await a.call('studio_offer', a.id, b.id, 'text', '海岸原稿', J({ format: 'warmth.text/1', lines: ['兩人遠行。'] }), id(), true); let tick = 1, token = null; await b.call('studio_act', work.id, b.id, id(), tick++, 'join', null, true)
    const cut = async (p, op, body = {}) => { const r = await p.call('studio_cut', work.id, p.id, id(), tick, op, true, token, J(body)); tick = r.tick; token = (await b.call('studio_cut_view', work.id, b.id, tick, null)).token }, film = (title, caption) => ({ format: 'warmth.cut/1', title, canvas: 'wide', palette: 'night', clips: [{ media: null, caption, from: 0, to: 30, fit: 'contain', volume: 0, fade: 0 }], music: null })
    await cut(a, 'grant'); await cut(b, 'grant'); await cut(b, 'submit', film('窗邊', '紙船')); await cut(a, 'approve'); await hold(a, 'mute')
    await sort({ 剪接片名: () => cut(a, 'submit', film('難聽的片名', '紙船')), 剪接字幕: () => cut(a, 'submit', film('窗邊', '難聽的字幕')), AI改名: () => a.call('party_ai_add', room, J(ai('難聽的名字')), seat), 新的AI: () => a.call('party_ai_add', room, J({ id: 'c2', name: '難聽的名字', persona: 'shy' })) }, { AI換個性: () => a.call('party_ai_add', room, J({ ...ai('小夏'), persona: 'shy' }), seat), 準備: () => a.call('party_ready', room, true) })
    await cut(b, 'submit', film('窗邊的船', '紙船靠岸')); await cut(a, 'approve'); await run("update public.warmth_link_party_rooms set fam = 'chain', phase = 'reveal' where id = $1", room)
    await sort({ 揭曉留言: () => a.call('party_fx_add', room, 'comment', '0.0', '難聽的話'), 英文留言: () => a.call('party_fx_add', room, 'comment', '0.0', 'loser') }, { 按表情: () => a.call('party_fx_add', room, 'react', '0.0', '😂'), 朋友留言: () => b.call('party_fx_add', room, 'comment', '0.0', '好好笑'), 離開: () => a.call('party_leave', room) })
  })

  await step('暫停發言：派對裡不能出題、不能畫；輪到他就跳過或交白卷，別人照常玩', async () => {
    const [a, b, c] = await crew('愛亂畫的人', '朋友', '朋友二'), ink = [{ k: 'add', op: { t: 's', pts: [1, 2, 3] } }], art = { v: 1, ops: [{ t: 's', pts: [1, 2, 3] }] }, late = (r) => run("update public.warmth_link_party_rooms set deadline = now() - interval '9 seconds' where id = $1", r)
    const party = async (mode) => { const { room, code } = await b.call('party_create', mode); for (const p of [a, c]) { await p.call('party_join', code); await p.call('party_ready', room, true) } await b.call('party_start', room); return room }, seat = (r, p) => one('select seat v from public.warmth_link_party_seats where room = $1 and pid = $2', r, p.id)
    const turn = async (r) => (await run('select n, drawers, how from public.warmth_link_party_turns where room = $1 order by n desc limit 1', r))[0], mine = async (r) => { const t = await turn(r); await run('update public.warmth_link_party_turns set drawers = array[$3::int] where room = $1 and n = $2', r, t.n, await seat(r, a)); return t.n }
    const r = await party('guess'); let n = await mine(r); await hold(a, 'mute'); for (const w of ['難聽的題目', 'you_are_ugly']) await fails(a.call('party_choices', r, n, J([{ w }])), 'LINK_HELD')
    await late(r); await b.call('party_state', r); assert.equal(await one('select how v from public.warmth_link_party_turns where room = $1 and n = $2', r, n), 'skip'); assert.ok((await turn(r)).n > n, '跳過這一輪')
    await lift(a); n = await mine(r); await a.call('party_choices', r, n, J([{ w: '貓' }])); await a.call('party_choose', r, n, 0); assert.ok((await a.call('party_ink', r, n, J(ink))).ok, '沒有被暫停的人照常畫'); await hold(a, 'mute'); await fails(a.call('party_ink', r, n, J(ink)), 'LINK_HELD'); await c.call('party_say', r, '狗')
    const m = await party('comic'); await fails(a.call('party_draft', m, 0, null, J(art)), 'LINK_HELD'); await fails(a.call('party_submit', m, 0, null, J(art)), 'LINK_HELD'); await fails(a.call('party_submit', m, 0, null, null, null, '難聽的題目'), 'LINK_'); for (const p of [b, c]) assert.ok((await p.call('party_submit', m, 0, null, J(art))).ok)
    await late(m); await b.call('party_state', m); assert.equal(await one('select step v from public.warmth_link_party_rooms where id = $1', m), 1, '時間到大家往下走'); assert.equal(await one("select count(*)::int v from public.warmth_link_party_pages where room = $1 and seat = $2 and (draw is not null or coalesce(txt, '') <> '')", m, await seat(m, a)), 0)
    assert.ok(!J(await one('select to_jsonb(x) v from public.warmth_link_party_rooms x where id = $1', m)).includes('難聽'))
  })

  await step('暫停發言：花體字、圈起來的字、點字也是字；愛心、旗子、表情不擋', async () => {
    const [a, b] = await crew('換字體的人', '朋友'), g = (await a.call('group_create', '兩個人', [(await pal(a, b), b.id)])).room, card = id(), C = (v) => () => a.call('card_save', card, J({ data: [{ k: 'name', v }] }), null), task = await put(a, g, 'todo', 'task', { title: '倒垃圾' }); await a.call('card_save', card, J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '阿落' }] }), null); await hold(a, 'mute')
    await sort(Object.fromEntries(['𝐆𝐨 𝐝𝐢𝐞', '𝓖𝓸 𝓭𝓲𝓮', 'ⓖⓞ ⓓⓘⓔ', '🅶🅾 🅳🅸🅴', '🄶🄾 🄳🄸🄴', '⠛⠕⠀⠙⠊⠑', 'ℊℴ ℯℯ', '⒢⒪ ⒟⒤⒠', 'ᚷᛟ', '𐌲𐍉', 'ﻛﻠﺐ', 'Ｇｏ', 'fuck'].map((w) => [w, async () => { await C(w)() }])), Object.fromEntries(['♥✿★', '🇹🇼', '😀'].map((w) => [w, C(w)])))
    await sort({ 待辦的小項目: () => put(a, g, 'todo', 'task', { data: { sub: [{ id: 's1', t: '𝐆𝐨 𝐝𝐢𝐞' }] } }, task) }, {})
  })

  await step('暫停發言：坑單照樣存得上去，新寫的、剛打開的別人先看不到；只改進度、收起來照常', async () => {
    const [a, b, c] = await crew('被停的人', '好友', '路人'), bad_ = '你真的很討厭', L = id(), L2 = id(), I = Array.from({ length: 5 }, id); await pal(a, b); let T = Date.now() - 6e4
    const row = (x) => ({ kind: 'anime', key: 't:' + x.id + '@anime', kt: T, born: T, ...x, t: Object.fromEntries(Object.keys(x.v).concat(x.list ? ['list'] : []).map((k) => [k, T])) }), push = async (lists, items = []) => { T += 5; const r = await a.call('den_push', J(lists.map(row)), J(items.map((x) => row({ list: L, ...x })))); assert.deepEqual(r.no, []); return r }
    await push([{ id: L, v: { title: '動畫', note: '慢慢看' } }, { id: L2, v: { title: '私底下' + bad_ } }], [{ id: I[0], v: { title: '第一部', state: 'doing', progress: { n: 3, of: 12 } } }, { id: I[1], v: { title: '藏著' + bad_, state: 'want', hide: true } }, { id: I[2], v: { title: '第三部', state: 'want' } }, { id: I[3], v: { title: '等確認' + bad_, state: 'wait' } }])
    await a.call('den_share', L, 'public', null, ['score', 'note'], null); const code = (await a.call('den_share', L, null, null, null, 'new')).list.code
    const sees = async () => { await calm(); return J([await c.call('den_open', L), await c.call('den_open', null, code), await b.call('den_open', L), await c.call('den_of', a.id), await b.call('den_of', a.id), await b.call('den_same', a.id), await b.call('home', a.id).catch(() => '')]) }
    assert.ok(!(await sees()).includes(bad_)); await hold(a, 'mute'); await nap(20)
    await push([], [{ id: I[0], v: { progress: { n: 4, of: 12, unit: '話' }, score: 80, last: '2026-12-24' } }]); await push([{ id: L, v: { ord: 7 } }]); assert.match(await sees(), /"n": ?4/, '只改進度、分數、順序的，別人照常看得到')
    await push([], [{ id: I[1], v: { hide: false } }, { id: I[3], v: { state: 'want' } }, { id: I[4], v: { title: '新的' + bad_, state: 'want' } }]); await push([], [{ id: I[2], v: { note: bad_ } }]); let t = await sees(); assert.ok(!t.includes(bad_)); assert.ok(t.includes('第一部') && !t.includes('第三部'))
    await push([], [{ id: I[0], v: { progress: { n: 5, of: 12, unit: bad_ } } }]); assert.ok(!(await sees()).includes(bad_), '單位')
    for (const x of [['public'], ['friends'], ['picked', [b.id]], [null, null, null, 'new']]) await fails(a.call('den_share', L2, x[0], x[1] ?? null, null, x[3] ?? null), 'LINK_HELD', J(x))
    await a.call('den_share', L, 'friends', null, ['score'], 'off'); assert.equal((await c.call('den_open', L)).none, true); await fails(a.call('den_share', L, 'public', null, null, null), 'LINK_HELD'); await fails(a.call('den_share', L, null, null, ['score', 'note'], null), 'LINK_HELD')
    await push([{ id: L, v: { title: bad_ } }]); assert.equal((await b.call('den_open', L)).none, true); assert.ok(J(await a.call('den_pull', 0)).includes(bad_), '自己的裝置還是拿得到')
    await lift(a); t = await sees(); assert.ok(t.includes(bad_) && t.includes('第三部'), '解除之後自己回來')
  })

  await step('暫停發言：禁言別人時附的原因、小考裡答錯的字，對方也看得到；禁言、作答本身照常', async () => {
    const [a, b, c] = await crew('群主', '朋友', '朋友二'), bad_ = '你真的很討厭'; await pal(a, b); await pal(a, c); const g = (await a.call('group_create', '群', [b.id, c.id])).room
    const quiz = await put(b, g, 'study', 'quiz', { title: '小考', data: { q: [{ id: 'q1', t: 'fill', q: '首都？', a: ['東京'] }, { id: 'q2', t: 'pick', q: '選', o: ['一', '二'], a: [1] }] } }), hand = (p, x) => p.call('study_hand', g, J({ [quiz.id]: x }), 5), seen = async () => J(await b.call('study_tries', g, quiz.id))
    await hold(a, 'mute'); await fails(a.call('mute', g, b.id, 10, bad_), 'LINK_HELD'); assert.ok((await a.call('mute', g, b.id, 10, '')).hush); assert.equal((await a.call('mute', g, b.id, 0)).hush, null)
    for (const x of [{ q1: bad_, q2: [1] }, { q1: '東京', q2: bad_ }, { q1: '東京', q2: [bad_] }, { q1: '東京', q2: { [bad_]: 1 } }]) assert.equal((await hand(a, x)).tries[0].bad.length, 1, J(x)); assert.ok(!(await seen()).includes(bad_)); assert.ok((await seen()).includes('東京'))
    await lift(a); await hand(a, { q1: '大阪', q2: [0] }); assert.ok((await seen()).includes('大阪'), '沒有被暫停的人，答錯的也看得到'); assert.ok((await a.call('mute', g, b.id, 10, '太吵了')).hush.note)
  })

  await step('圖片與檔案：給人看過的，刪掉之後不能用同一個編號換成別張；沒傳完的可以重來', async () => {
    const [a, b, evil] = await crew('主人', '朋友', '接手編號的人'), ab = await pal(a, b), be = await pal(b, evil), m = await pic(a), k = await blob(a, ab), f = id(), info = J({ name: '合約.pdf', size: 5, mime: 'application/pdf', of: 1 }), file = (p, room, s) => p.call('mini_file_put', room, f, 0, Buffer.from(s).toString('base64'), info)
    const post = (await a.call('moment_post', J({ type: 'image', text: '照片', media: [m], see: 'public' }))).id; await file(a, ab, 'hello'); assert.ok((await b.call('media', m, 0)).data)
    await a.call('media_drop', [m]); await a.call('mini_blob_drop', k); await a.call('mini_file_drop', [f])
    for (const [who, room] of [[a, ab], [evil, be]]) { await fails(who.call('media_put', m, png(), '{}'), 'LINK_BAD', who.name); await fails(who.call('mini_blob_put', room, k, png(), '換掉的'), 'LINK_BAD', who.name); await fails(file(who, room, 'EVIL!'), 'LINK_BAD', who.name) }
    await fails(b.call('media', m, 0), 'LINK_NOT_FOUND'); await fails(b.call('mini_blob', k), 'LINK_NOT_FOUND'); assert.ok(post)
    // 傳到一半斷線：同一個編號可以從頭再傳，別人不行
    const half = id(), part = 'data:image/png;base64,' + Buffer.alloc(3000, 1).toString('base64'), up = (p, i) => p.call('media_put', half, part, J({ part: i, of: 2 })); await up(a, 0); await a.call('media_drop', [half]); await fails(up(evil, 0), 'LINK_BAD'); await up(a, 0); assert.equal((await up(a, 1)).ready, true)
    // 表情包、主題：原主可以再用同一個編號（換手機重新整理時會這樣），別人不行
    const pack = id(), th = id(), look = J({ bg: { k: 'wall', id: 'rain' } }); await a.call('sticker_pack_save', pack, '貓', true); await a.call('theme_save', th, '雨天', '', 'all', look); await a.call('sticker_pack_drop', pack); await a.call('theme_drop', th)
    await fails(evil.call('sticker_pack_save', pack, '貓', true), 'LINK_'); await fails(evil.call('theme_save', th, '雨天', '', 'all', look), 'LINK_'); await a.call('sticker_pack_save', pack, '貓', true); await a.call('theme_save', th, '雨天', '', 'all', look); await fails(b.call('sticker_pack', id(), null), 'LINK_NOT_FOUND')
  })

  await step('註銷：先提出、後來才打開好友系統的人，一樣誰都找不到', async () => {
    const uid = id(); await run('insert into auth.users(id,email) values ($1,$2)', uid, uid + '@test.invalid'); assert.equal((await close({ uid })).ok, true); const me = await session({ uid }), h = await me.call('hello', '晚來的'), [s] = await crew('路人')
    assert.equal(await one('select public.warmth_link__is_quiet($1) v', h.id), true); assert.equal((await s.call('request', h.code, '')).state, 'not_found'); assert.equal((await s.call('find', h.code)).found, false)
    await keep({ uid }); assert.equal(await one('select public.warmth_link__is_quiet($1) v', h.id), false); await s.call('request', h.code, ''); assert.equal((await me.call('requests')).incoming.length, 1, '取消之後照常')
  })

  await step('註銷：兩個視窗同時按提出和取消，一樣算次數，也不會洗好友的聊天', async () => {
    const [a, b] = await crew('反覆的人', '朋友'), ab = await pal(a, b), x = await connect(), y = await connect(), before = (await heard(b, ab)).length; await close(a); let shut = 0
    for (let i = 0; i < 6; i++) { await x.query('begin'); await x.query('select public.warmth_account_keep($1)', [a.uid]); const p = y.query('select public.warmth_account_close($1) v', [a.uid]).then((r) => r.rows[0].v); await nap(80); await x.query('commit'); if ((await p).ok) shut++ }
    assert.ok(shut <= 3, '一天提出了 ' + (shut + 1) + ' 次'); const lines = (await heard(b, ab)).length - before; assert.ok(lines <= 8, '洗出 ' + lines + ' 行')
  })

  await step('註銷中、不公開：在別人主頁的留言、做的表情包、是不是在線，陌生人也看不到他', async () => {
    const [t, m, s, f] = await crew('隱形人QX', '主人', '路人', '好友'); await pal(t, m); await pal(t, f); await pal(m, f); const pack = id(); await m.call('card_save', id(), J({ purpose: 'daily', title: '日常', see: 'public', data: [{ k: 'name', v: '主人' }] }), null)
    await page(m, Mod('bo', 'board', 'all', { who: 'met' })); await t.call('wall_say', m.id, '我來過'); await t.call('sticker_pack_save', pack, '貓貓', true); await t.call('privacy_more', J({ presence_to: 'all' })); await s.call('lookup', 'code', t.code); const live = () => run('update public.warmth_link_profiles set active_at = now() where id = $1', t.id); await live()
    const sees = async (p) => { await calm(); const out = {}; for (const [k, go] of Object.entries({ find: () => p.call('find', t.code), wall: () => p.call('wall', m.id, null), home: () => p.call('home', m.id), pack: () => p.call('sticker_pack', pack, null), look: () => p.call('lookup', 'code', t.code) })) out[k] = J(await go().catch((e) => e.message)).includes('QX'); return Object.keys(out).filter((k) => out[k]) }
    assert.deepEqual(await sees(s), ['find', 'wall', 'home', 'pack', 'look']); await close(t); await live(); assert.deepEqual(await sees(s), [], '註銷中'); assert.ok((await sees(f)).includes('wall'), '好友照舊'); assert.notEqual((await s.call('peek', t.id).catch(() => null))?.on, true)
    await keep(t); await run("select public.warmth_link__quiet_set($1, 'hold', true)", t.id); assert.deepEqual(await sees(s), [], '不公開')
  })

  await step('只有密碼、或已經被登出的登入：不能用這個帳號發文、留言、按讚、檢舉，也看不到對話包紀錄', async () => {
    const [a, b] = await crew('開了兩步驟的人', '一般人'); await run("insert into auth.mfa_factors values ($1,$2,'verified')", id(), a.uid)
    const login = async (p, aal, live = true) => { const sid = id(), s = await session(p); if (live) await run('insert into auth.sessions(id,user_id,aal) values ($1,$2,$3)', sid, p.uid, aal); await s.c.query("select set_config('request.jwt.claims',$1,false)", [J({ sub: p.uid, session_id: sid, aal, role: 'authenticated' })]); return s.c }
    const post = (c) => c.query("insert into public.warmth_forum_posts(author_name, anon, kind, board, title, body) values ('某人', false, 'player', 'daily', '標題', '這是一篇夠長的文章內容')"), say_ = (c, p) => c.query("insert into public.warmth_forum_comments(post_id, author_name, anon, kind, body) values ($1, '某人', false, 'player', '留言')", [p]), like = (c, p) => c.query('insert into public.warmth_forum_likes(post_id) values ($1)', [p]), un = (c, p) => c.query('delete from public.warmth_forum_likes where post_id = $1', [p])
    const plain = await login(b, 'aal1'), full = await login(a, 'aal2'); await post(plain); const p = await one('select max(id) v from public.warmth_forum_posts'); await post(full); await like(full, p); await run('grant select on public.warmth_qpack_tx to authenticated'); await run("insert into public.warmth_qpack_tx(user_id, amount, balance, kind, ref) values ($1, 100, 100, 'buy', 'order-1')", a.uid)
    for (const [name, c] of [['只有密碼', await login(a, 'aal1')], ['已被登出', await login(a, 'aal2', false)]]) {
      for (const go of [() => post(c), () => say_(c, p)]) await assert.rejects(go(), /row-level security|FORUM_/, name); assert.equal((await un(c, p)).rowCount, 0, name + '收回讚'); await assert.rejects(like(c, p), /row-level security/, name); assert.equal((await c.query('select 1 from public.warmth_qpack_tx')).rows.length, 0, name); assert.ok((await c.query('select 1 from public.warmth_forum_posts')).rows.length, '看還是看得到')
    }
    await say_(full, p); assert.equal((await un(full, p)).rowCount, 1); await like(plain, p); await say_(plain, p); assert.equal((await full.query('select 1 from public.warmth_qpack_tx')).rows.length, 1); assert.equal(await one('select count(*)::int v from public.warmth_forum_posts'), 2)
  })
})
if (bad.length) { console.log(`\n${bad.length} 項沒過`); process.exitCode = 1 } else console.log('\n全部通過')

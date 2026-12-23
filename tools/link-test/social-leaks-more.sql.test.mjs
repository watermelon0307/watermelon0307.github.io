// social-leaks 的覆核：同樣的洩漏，換一種寫法、換一個人、先後順序換過來，還擋不擋得住。只用本機臨時 PostgreSQL。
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
  const fails = (p, code) => assert.rejects(p, (e) => e.message.startsWith(code) || assert.fail(`${code} ← ${e.message}`))
  const crew = async (...names) => { const out = []; for (const n of names) out.push(await person(n)); return out }
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const say = async (p, room, t) => (await p.call('send', room, 'text', t, '{}', id())).id
  const put = (p, room, app, kind, item, iid = id(), ver = null) => p.call('mini_put', room, app, kind, iid, J(item), ver).then((r) => r.item)
  const agree = async (room, f, past, ...who) => { for (const p of who) await p.call('ai_scope', room, f, true, past) }
  const read = async (p, room, f, app = 'chat') => J(await sv('ai_read', p.uid, room, f, app, null, null, null, 400))
  const has = (s, t) => assert.ok(s.includes(t), `少了「${t}」：${s.slice(0, 400)}`), not = (s, t) => assert.ok(!s.includes(t), `多了「${t}」：${s.slice(0, 400)}`)
  const trio = async (...n) => { const [a, b, c] = await crew(...n); await pal(a, b); await pal(a, c); return [a, b, c, (await a.call('group_create', '三個人', [b.id, c.id])).room] }

  await step('分享還蓋著的：我看得到、群裡有人還看不到，標題一樣不貼', async () => {
    const [a, b, c, g] = await trio('甲', '乙', '丙')
    const book = await put(a, g, 'diary', 'book', { title: '日記', data: { mode: 'swap' } }), slot = '2026-12-01'
    const e = await put(b, g, 'diary', 'entry', { title: '乙的標題', parent: book.id, slot }); await put(a, g, 'diary', 'entry', { title: '甲的標題', parent: book.id, slot })
    has(J(await a.call('mini', g, 'diary', 0)), '乙的標題'); not(J(await c.call('mini', g, 'diary', 0)), '乙的標題')
    await a.call('mini_share', g, 'diary', e.id); await a.call('mini_share', g, 'diary', e.id, '乙的標題'); await b.call('mini_share', g, 'diary', e.id, '乙的標題')
    not(J(await c.call('messages', g)), '乙的標題'); not(J(await c.call('rooms')), '乙的標題')
    await put(c, g, 'diary', 'entry', { title: '丙的標題', parent: book.id, slot }); await a.call('mini_share', g, 'diary', e.id, '乙的標題'); has(J(await c.call('messages', g)), '乙的標題')
  })

  await step('AI：收進共同記憶的那句話是別人說的，說的人沒同意就不給', async () => {
    const [a, b, c, g] = await trio('甲', '乙', '沒同意'); const day = '2026-12-01'
    const w = await put(a, g, 'memory', 'memory', { title: '丙說過的話', data: { t: 'past', day, quote: { p: c.id, day, text: '丙說過的話' } } }), mine = await put(a, g, 'memory', 'memory', { title: '甲自己說的', data: { t: 'past', day, quote: { p: a.id, day, text: '甲自己說的' } } })
    for (const p of [a, b, c]) for (const x of [w, mine]) await p.call('mini_mark', x.id, 'agree', J(true))
    await agree(g, 'memory', true, a, b); let r = await read(a, g, 'memory', 'memory'); has(r, '甲自己說的'); not(r, '丙說過的話')
    await agree(g, 'memory', true, c); has(await read(a, g, 'memory', 'memory'), '丙說過的話')
  })

  await step('AI：週報的稿子裡勾進來的，是別人寫的東西，不跟著稿子給', async () => {
    const [a, b] = await crew('甲', '乙'), ab = await pal(a, b), week = await put(a, ab, 'weekly', 'week', { title: '週報', slot: '2026-12-07', data: {} })
    for (const p of [a, b]) await put(p, ab, 'weekly', 'part', { parent: week.id, body: '我的一句話', data: { items: [{ k: 'memory', id: id(), t: '別人寫的標題', s: '別人寫的內容' }] } })
    await agree(ab, 'theme', true, a, b); const r = await read(a, ab, 'theme', null); has(r, '我的一句話'); not(r, '別人寫的')
  })

  await step('AI：投票選出來的片名、自動化寫進日程的字，都不是掛名那個人寫的', async () => {
    const [a, b, c, g] = await trio('甲', '乙', '只同意以後的')
    const p = await put(a, g, 'poll', 'poll', { title: '看哪部', data: { options: [{ t: '甲寫的片' }, { t: '乙寫的片' }], add: true, club: { at: new Date(Date.now() + 3 * 864e5).toISOString(), len: 120, tz: 'Asia/Taipei' } } })
    const at = (await c.call('poll_add', p.id, '丙寫的片')).at; await c.call('mini_mark', p.id, 'vote', J({ o: [at] })); await sv0('poll_settle', p.id, a.id, null)
    assert.equal((await db.query("select count(*)::int n from warmth_mini_items where room_id=$1 and app in ('watch','calendar') and title like '%丙寫的片%'", [g])).rows[0].n, 2)
    await put(a, g, 'flow', 'rule', { title: '規則', data: { tz: 'Asia/Taipei', when: { t: 'done' }, then: { t: 'event', text: '慶祝{什麼}', days: 3, at: '19:00' } } })
    const t = await put(c, g, 'todo', 'task', { title: '丙的待辦' }); await c.call('mini_put', g, 'todo', 'task', t.id, J({ state: 'done' }), t.ver); await db.query('select public.warmth_link__flow_run()').catch(() => {})
    assert.equal((await db.query("select count(*)::int n from warmth_mini_items where room_id=$1 and app='calendar' and title='慶祝丙的待辦'", [g])).rows[0].n, 1)
    await agree(g, 'theme', true, a, b); await agree(g, 'theme', false, c);
    const r = await read(a, g, 'theme', null); not(r, '丙寫的片'); not(r, '丙的待辦')
    await agree(g, 'theme', true, c); const z = await read(a, g, 'theme', null); has(z, '丙寫的片'); has(z, '丙的待辦')
  })

  await step('不給誰看：對方不是好友了，再改內容，名單也不能少掉他', async () => {
    const [a, b, d] = await crew('發文的', '避開的', '看得到的'); for (const p of [b, d]) await pal(a, p); const open = () => db.query('update warmth_link_friends set see_me=true, see_them=true'); await open()
    const m = (await a.call('moment_post', J({ type: 'text', text: '不給乙看', see: 'except', see_ids: [b.id], key: id() }))).id, sees = (p) => p.call('moment', m).then(() => true, () => false)
    assert.deepEqual([await sees(b), await sees(d)], [false, true]); await a.call('unfriend', b.id); await a.call('moment_edit', m, J({ text: '改了幾個字' })); await pal(a, b); await open()
    assert.deepEqual([await sees(b), await sees(d)], [false, true])
  })

  await step('刪掉人很多的標籤：狀態的名單整份留著，再存一次也不會少', async () => {
    const [a, z] = await crew('人很多的', '走了又回來的'), ids = []
    for (let i = 0; i < 130; i++) { const u = id(), p = id(); ids.push(p); await db.query('insert into auth.users(id,email) values ($1,$2)', [u, u + '@test.invalid']); await db.query("insert into warmth_link_profiles(id,user_id,code,nickname) values ($1,$2,$3,'路人')", [p, u, [...String(100000 + i * 7)].map((x) => 'ABCDEFGHJK'[x]).join('').padStart(8, '9')]); await db.query('insert into warmth_link_friends(user_id,friend_id) values ($1,$2),($2,$1)', [a.id, p]) }
    const tag = (await a.call('tag_save', null, '全公司', 1, ids)).id; await a.call('privacy_more', J({ mood_to: { k: 'not', tags: [tag], ids: [] } }))
    const m = (await a.call('moment_post', J({ type: 'text', text: '不給同事', see: 'except', see_ids: [tag], key: id() }))).id
    await a.call('tag_drop', tag); const now = async () => (await db.query("select jsonb_array_length(privacy #> '{mood_to,ids}') n, (select cardinality(see_ids) from warmth_link_moments where id=$2) s from warmth_link_profiles where id=$1", [a.id, m])).rows[0]
    assert.deepEqual(await now(), { n: 130, s: 130 }); await a.call('privacy_more', J({ mood_to: (await a.call('privacy_more')).mood_to })); assert.deepEqual(await now(), { n: 130, s: 130 })
    // 除外的人解除好友以後再存一次，加回來還是看不到
    await pal(a, z); const ids_ = [...(await a.call('privacy_more')).mood_to.ids, z.id]; await a.call('privacy_more', J({ mood_to: { k: 'not', tags: [], ids: ids_ } })); await a.call('unfriend', z.id)
    await a.call('privacy_more', J({ mood_to: { k: 'not', tags: [], ids: ids_ } })); await pal(a, z); assert.equal((await db.query('select public.warmth_link__mood_to($1,$2) v', [a.id, z.id])).rows[0].v, false)
  })

  await step('名片夾：排版零件改成只有自己、還原舊版、封鎖，收著的那一份都跟著拿掉', async () => {
    const [a, c, e] = await crew('主人', '收著的', '不是好友'); await pal(a, c); const day = id(), look = (see) => ({ theme: 'mist', layout: [{ t: 'txt', i: 'p1', x: 0, y: 0, w: 90, tx: '貼上去的悄悄話', ...(see && { see }) }, { t: 'txt', i: 'p2', x: 0, y: 40, w: 90, tx: '一直公開的' }] })
    const save = (patch) => a.call('card_save', day, J(patch), null), kept = async (p) => J(await p.call('card_kept', J({ id: (await p.call('card_kept')).items[0].id })))
    await save({ purpose: 'daily', see: 'public', data: [{ k: 'name', v: '日常' }, { k: 'mbti', v: 'INFP' }], look: look() }); for (const p of [c, e]) await p.call('card_keep', day, true); has(await kept(e), '悄悄話')
    await save({ look: look('friends') }); has(await kept(c), '悄悄話'); not(await kept(e), '悄悄話'); await save({ look: look('me') }); not(await kept(c), '悄悄話'); has(await kept(c), '一直公開的')
    await save({ look: { theme: 'mist' } }); for (const p of [c, e]) not(await kept(p), '悄悄話')
    // 好友時收下限好友的欄位，後來被封鎖又解除：不是好友了，不能留著
    await save({ data: [{ k: 'name', v: '日常' }, { k: 'mbti', v: 'ENTJ', see: 'friends' }] }); await c.call('card_keep', day, true); has(await kept(c), 'ENTJ')
    await a.call('block', c.id); await a.call('unblock', c.id); not(await kept(c), 'ENTJ')
  })

  await step('AI：合併轉發、轉發機器人說的話、同時送，都讀不到第三個人', async () => {
    const [a, b, c, d] = await crew('甲', '轉發的', '第三個人', '丁'), ab = await pal(a, b), bc = await pal(b, c), bd = await pal(b, d), m = await say(c, bc, '第三個人的話')
    await agree(ab, 'digest', true, a, b); await agree(ab, 'assist', true, a, b); await agree(ab, 'translate', true, a, b)
    const cid = id(); await Promise.all([b.call('forward', [m], [ab, bd], false, '', cid), b.call('forward', [m], [ab], true, '', id())])
    await b.call('forward', [m], [ab, bd], false, '', cid)   // 斷線重送：同一則
    for (const f of ['digest', 'assist']) not(await read(a, ab, f), '第三個人的話')
    const got = (await a.call('messages', ab)).messages.filter((x) => x.kind === 'text'); assert.equal(got.length, 1); assert.deepEqual(await sv('ai_text', a.uid, ab, got.map((x) => x.id)), [])
    // 別人轉給我、我改過字再轉回去：還是別人的話
    const back = (await d.call('messages', bd)).messages.find((x) => x.body === '第三個人的話'); await b.call('manage', back.id, 'edit', '第三個人的話，改一個字'); await b.call('forward', [back.id], [ab], false, '', id()); not(await read(a, ab, 'digest'), '第三個人的話')
  })

  await step('名片：另一個身分，用備註、封鎖、檔案、解除好友都對不上本人', async () => {
    const [a, b] = await crew('本尊', '好奇的'); await pal(a, b); const oc = id(), pic = id(), img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    await a.call('media_put', pic, img); await a.call('card_save', oc, J({ purpose: 'oc', alias: true, see: 'public', data: [{ k: 'name', v: '黑羽' }, { k: 'mbti', v: 'INTJ', see: 'friends' }, { k: 'avatar', v: { img: pic } }] }), null); await b.call('card_keep', oc, true)
    const look = async () => J([await b.call('card', oc, null, null, null, null), (await b.call('card_kept')).items, await b.call('media', pic).then((x) => x.name, (e) => e.message)]), before = await look()
    not(before, 'INTJ'); not(before, a.id); await b.call('block', a.id); assert.equal(await look(), before); await b.call('unblock', a.id); assert.equal(await look(), before)
  })

  async function sv0(fn, ...v) { return (await db.query(`select public.warmth_link__${fn}(${v.map((_, i) => '$' + (i + 1)).join(',')}) v`, v)).rows[0].v }
  if (bad.length) { console.error('\n沒過：' + bad.join('、')); process.exitCode = 1 }
})

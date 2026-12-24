// 斷開來往、管理者刪除、註銷、檢舉之後的幾個缺口：手上只有普通登入帳號，直接呼叫開放的函式。
// 每一段都是曾經真的做得到的事：被刪掉的好友還看得到對方換了名字和照片、寫的人把管理者刪掉的放回來、註銷的人的內容留在別人手機裡。只用本機臨時 PostgreSQL。
//   只跑其中幾段：node social-gaps.sql.test.mjs 斷開 註銷
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const J = JSON.stringify, only = process.argv.slice(2), bad = []
await withRoomDatabase(null, async ({ db, person: born, session }) => {
  const run = async (sql, ...v) => (await db.query(sql, v)).rows, one = async (sql, ...v) => (await run(sql, ...v))[0]?.v
  await run('alter table auth.users add column if not exists phone text')
  await run("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')")
  await run('create table if not exists public.warmth_push_subs(user_id uuid)')
  await run('create table if not exists public.warmth_push_queue(id text primary key, user_id uuid, device_id text, kind text, title text, body text, url text, tag text, due_at timestamptz, sent_at timestamptz, cancelled_at timestamptz)')
  const face = (n) => 'data:image/png;base64,' + Buffer.from('face-' + n + '-'.repeat(60)).toString('base64')
  const person = async (name) => {
    const p = await born(name)
    p.nickname = name
    p.put = async (room, app, kind, item, opt = {}) => (await p.call('mini_put', room, app, kind, opt.id ?? id(), J(item), opt.ver ?? null)).item
    p.drop = (x) => p.call('mini_drop', x, false); p.back = (x) => p.call('mini_drop', x, true)
    p.sync = (room, app, since = 0) => p.call('mini', room, app, since)
    p.peer = async (room) => (await p.call('rooms')).rooms.find((r) => r.id === room)?.peer
    return p
  }
  const crew = (...names) => Promise.all(names.map((n) => person(n)))
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const group = async (o, name, ...who) => (await o.call('group_create', name, who.map((w) => w.id))).room
  const say = async (p, room, t) => (await p.call('send', room, 'text', t, '{}', id())).id
  const fails = (p, code, why = '') => assert.rejects(p, (e) => e.message.startsWith(code) || assert.fail(`${code} ← ${e.message} ${why}`))
  const step = async (name, fn) => {
    if (only.length && !only.some((x) => name.includes(x))) return
    try { await run('delete from public.warmth_link_rate'); await fn(); console.log('✓ ' + name) } catch (e) { bad.push(name); console.log('✗ ' + name + '\n    ' + String(e.message).split('\n').slice(0, 12).join('\n    ') + (e.where ? '\n    ' + e.where.split('\n').slice(0, 2).join(' ← ') : '')) }
  }

  await step('斷開來往之後，對方那邊的名字和大頭貼停在那一刻；後來又封鎖也看不出來', async () => {
    const [a, b] = await crew('阿遠', '小滿'); await a.call('profile_set', '阿遠', face(1)); const ab = await pal(a, b); await say(a, ab, '晚安'); const kept = await say(a, ab, '這句收藏')
    await b.call('favorite', [kept], true, null); const ev = await a.put(ab, 'calendar', 'event', { title: '看海', due: new Date(Date.now() + 864e5).toISOString() })
    assert.equal((await b.peer(ab)).nickname, '阿遠'); await a.call('unfriend', b.id)
    await a.call('profile_set', '換了名字', face(2))
    let p = await b.peer(ab); assert.deepEqual([p.nickname, p.avatar, p.friend], ['阿遠', face(1), false]); assert.ok(p.face && p.face !== (await one('select face v from public.warmth_link_profiles where id = $1', a.id)), '短碼也是當時那一張的')
    assert.equal((await b.call('rooms', J({ [a.id]: p.face }))).rooms.find((r) => r.id === ab).peer.avatar, null, '手上有那一張就不再傳')
    let r = await b.call('room', ab); assert.deepEqual([r.peer.nickname, r.peer.avatar, r.peer.face], ['阿遠', face(1), p.face]); assert.ok(!J(r).includes('換了名字') && !J(r).includes(face(2)))
    assert.equal((await b.call('room', ab, J({ [a.id]: p.face }))).peer.avatar, null, '聊天室也一樣：手上有那一張就不再傳')
    assert.equal((await b.call('favorites')).rows[0].who, '阿遠'); assert.equal((await b.call('mini_mine', new Date().toISOString(), new Date(Date.now() + 7 * 864e5).toISOString())).items.find((x) => x.id === ev.id).name, '阿遠')
    // 之後又封鎖：聊天室一個字都沒變，看不出又發生了什麼
    const was = J([await b.call('rooms'), await b.call('room', ab)]); await a.call('block', b.id); assert.equal(J([await b.call('rooms'), await b.call('room', ab)]), was)
    // 直接封鎖的，和刪好友的樣子一樣
    const [c, d] = await crew('直接封鎖的', '另一邊'), cd = await pal(c, d); await c.call('block', d.id); await c.call('profile_set', '也換了名字', face(3)); p = await d.peer(cd); assert.deepEqual([p.nickname, p.friend], ['直接封鎖的', false])
    // 又加回來：馬上是現在的；再斷開，停在新的那一刻
    await a.call('unblock', b.id); await pal(b, a); p = await b.peer(ab); assert.deepEqual([p.nickname, p.avatar, p.friend], ['換了名字', face(2), true])
    await b.call('unfriend', a.id); await b.call('profile_set', '小滿二號'); assert.equal((await a.peer(ab)).nickname, '小滿', '反過來也一樣')
    await a.call('unfriend', b.id); assert.equal(await one('select count(*)::int v from public.warmth_link_rooms where id = $1 and gone is null', ab), 0, '兩邊都走了就整個清掉')
  })

  await step('升級前就只剩一邊的聊天室：補上當時（升級那一刻）的樣子', async () => {
    const [a, b] = await crew('舊好友', '留下的'), ab = await pal(a, b); await a.call('unfriend', b.id); await run('update public.warmth_link_rooms set was = null where id = $1', ab)
    const sql = await (await import('node:fs/promises')).readFile(new URL('../../supabase/migrations/20270405_warmth_link_chat.sql', import.meta.url), 'utf8'), fix = sql.match(/update public\.warmth_link_rooms r set was = [\s\S]*?;\n/)[0]
    await run(fix); await a.call('profile_set', '之後改的'); assert.equal((await b.peer(ab)).nickname, '舊好友'); await run(fix); assert.equal((await b.peer(ab)).nickname, '舊好友', '再套一次不會變成現在的')
    const [c, d] = await crew('還在的', '也還在'), cd = await pal(c, d); await run(fix); assert.equal(await one('select was v from public.warmth_link_rooms where id = $1', cd), null, '兩個人都在的不動')
  })

  await step('管理者刪掉的，寫的人不能自己放回來；自己刪的、兩個人的聊天照舊', async () => {
    const [o, a, m] = await crew('群主', '寫的人', '管理的人'); await pal(o, a); await pal(o, m); const am = await pal(a, m), g = await group(o, '讀書會', a, m), kinds = [['wish', 'wish', { title: '願望' }], ['notes', 'page', { title: '筆記' }], ['calendar', 'event', { title: '約會', due: new Date(Date.now() + 864e5).toISOString() }]]
    for (const [app, kind, item] of kinds) {
      const x = await a.put(g, app, kind, item); await o.drop(x.id); await fails(a.back(x.id), 'LINK_FORBIDDEN', app); await fails(a.put(g, app, kind, item, { id: x.id }), 'LINK_', '用同一個編號再寫一次也不行'); assert.ok(!(await a.sync(g, app)).items.some((y) => y.id === x.id), app + ' 還是刪掉的')
      await o.back(x.id); assert.ok((await a.sync(g, app)).items.some((y) => y.id === x.id), '管理者自己可以放回來'); await a.drop(x.id); await a.back(x.id); assert.ok((await a.sync(g, app)).items.some((y) => y.id === x.id), '自己刪的自己可以放回來')
      const z = await a.put(am, app, kind, item); await m.drop(z.id); await a.back(z.id); assert.ok((await m.sync(am, app)).items.some((y) => y.id === z.id), '兩個人的聊天：誰刪的都放得回來')
    }
    // 一次刪很多個也算；群主換人之後，還是放不回來
    const x = await a.put(g, 'todo', 'list', { title: '清單' }), t = await a.put(g, 'todo', 'task', { title: '買票', parent: x.id }); await o.call('mini_many', g, 'todo', J([{ id: t.id, drop: true }])); await fails(a.back(t.id), 'LINK_FORBIDDEN')
    await o.call('owner_set', g, m.id); await fails(a.back(t.id), 'LINK_FORBIDDEN', '刪的人已經不是管理者了也一樣'); await m.back(t.id); assert.ok((await a.sync(g, 'todo')).items.some((y) => y.id === t.id))
    // 管理者先刪了裡面的一件，寫的人再把整張刪掉、放回來：那一件不會跟著回來
    await m.drop(t.id); await a.drop(x.id); await a.back(x.id); const left = (await a.sync(g, 'todo')).items.map((y) => y.id); assert.ok(left.includes(x.id) && !left.includes(t.id))
  })

  await step('對沒刪掉的東西按「復原」什麼都不做：開討論的人放不出別人自己收回的發言', async () => {
    const [o, a, b] = await crew('群主', '開討論的', '發言後收回的'); await pal(o, a); await pal(o, b); const g = await group(o, '討論', a, b)
    const topic = await a.put(g, 'talk', 'topic', { title: '孤獨搖滾', data: { key: 'w:bocchi@anime' } }), post = await b.put(g, 'talk', 'post', { parent: topic.id, body: '說錯話了' }); await b.drop(post.id)
    for (const p of [a, o]) { assert.deepEqual(await p.back(topic.id), { gone: false }); assert.equal(await one('select gone v from public.warmth_mini_items where id = $1', post.id), true) }
    await a.drop(topic.id); await a.back(topic.id); assert.equal(await one('select gone v from public.warmth_mini_items where id = $1', post.id), true, '整間刪掉再放回來，也不會多出他早就收回的')
  })

  await step('相冊：一次刪三百張照樣可以，全部都能復原；管理者拿掉的照片，放的人在「最近刪除」看不到也放不回來', async () => {
    const [o, a] = await crew('群主', '放照片的'); await pal(o, a); const g = await group(o, '相冊群', a); await a.put(g, 'wish', 'wish', { title: '開個頭' })
    const ids = (await run("insert into public.warmth_mini_items(id, room_id, app, kind, author, editor, rev, ver, data) select gen_random_uuid(), $1, 'album', 'photo', $2, $2, 1, 1, '{}' from generate_series(1, 600) returning id", g, a.id)).map((x) => x.id), alive = () => one("select count(*)::int v from public.warmth_mini_items where room_id = $1 and kind = 'photo' and not gone", g)
    for (const back of [false, true]) { for (let i = 0; i < 600; i += 300) assert.equal((await a.call('album_drop', ids.slice(i, i + 300), back)).n, 300); assert.equal(await alive(), back ? 600 : 0) }
    await o.call('album_drop', ids.slice(0, 2)); await a.call('album_drop', [ids[2]]); assert.deepEqual((await a.call('album_bin', g)).items.map((x) => x.id), [ids[2]]); assert.equal((await o.call('album_bin', g)).items.length, 3)
    assert.equal((await a.call('album_drop', ids.slice(0, 3), true)).n, 1); assert.equal(await alive(), 598); assert.equal((await o.call('album_drop', ids.slice(0, 2), true)).n, 2); assert.equal(await alive(), 600)
  })

  await step('被檢舉下架的自訂小程式：寫的人和群主都放不回來，營運可以還原', async () => {
    const [o, a] = await crew('群主', '做小程式的'); await pal(o, a); const g = await group(o, '工坊', a), take = (x, down) => one("select public.warmth_link__take('forge', $1, $2) v", x, down)
    const x = (await a.call('forge_save', g, id(), J({ title: '抽籤', html: '<!doctype html><html><head><meta charset="utf-8"><title>抽籤</title></head><body><p>抽一張</p></body></html>' }), null)).item, since = (await o.sync(g, 'forge')).rev; await take(x.id, true)
    const r = await o.sync(g, 'forge', since); assert.ok(r.items.some((y) => y.id === x.id && y.gone), '開著的人也會收掉'); await fails(a.back(x.id), 'LINK_FORBIDDEN'); await fails(o.back(x.id), 'LINK_FORBIDDEN'); await take(x.id, false); assert.ok((await o.sync(g, 'forge')).items.some((y) => y.id === x.id))
    await a.drop(x.id); await take(x.id, true); await fails(a.back(x.id), 'LINK_FORBIDDEN', '先自己刪掉也一樣')
  })

  await step('有人註銷：別人手機裡的那一份會整個重新拿，也會被叫醒', async () => {
    const [a, b, c] = await crew('留下的', '要註銷的', '只投過票的'); await pal(a, b); await pal(a, c); const g = await group(a, '群', b, c), other = await group(a, '沒關係的群', c)
    const mine = await a.put(g, 'wish', 'wish', { title: '我的願望' }), his = await b.put(g, 'wish', 'wish', { title: '他的願望' }); await a.put(other, 'wish', 'wish', { title: '別的' }); await c.call('mini_mark', mine.id, 'up', J(true)).catch(() => {})
    let r = await a.sync(g, 'wish'); assert.equal(r.wiped, 0); const at = r.rev, pulse = async () => Number(await one('select coalesce(max(rev), 0) v from public.warmth_friend_pulse where pid = $1', a.id)), p0 = await pulse()
    await run('delete from auth.users where id = $1', b.uid)
    r = await a.sync(g, 'wish', at); assert.ok(r.wiped > at, '叫手機整個重新拿'); assert.ok(await pulse() > p0, '有叫醒'); r = await a.sync(g, 'wish'); assert.deepEqual(r.items.map((x) => x.id), [mine.id]); assert.ok(!J(r).includes('他的願望'))
    assert.equal((await a.sync(other, 'wish')).wiped, 0, '沒關係的聊天室不用重拿')
  })

  await step('我封鎖或解除了誰：手機上那一份也會整個重新拿，只有自己知道', async () => {
    const [a, b, c] = await crew('封鎖別人的', '被封鎖的', '不相干的'); await pal(a, b); await pal(a, c); const g = await group(a, '群', b, c), x = await b.put(g, 'wish', 'wish', { title: '他的願望' }), veil = async (p) => (await p.sync(g, 'wish')).veil
    const before = await veil(a); assert.equal(before, ''); await a.call('block', b.id); const during = await veil(a); assert.ok(during && during !== before); assert.ok(!(await a.sync(g, 'wish')).items.some((y) => y.id === x.id)); assert.equal(await veil(b), '', '被封鎖的人看不出來'); assert.equal(await veil(c), '')
    await a.call('unblock', b.id); assert.equal(await veil(a), before); assert.ok((await a.sync(g, 'wish')).items.some((y) => y.id === x.id))
  })

  await step('刪除和復原也算次數；空白的位置不會變成看不懂的錯誤', async () => {
    const [a, b] = await crew('一直按的', '好友'), ab = await pal(a, b), x = await a.put(ab, 'wish', 'wish', { title: '願望' }); await run('delete from public.warmth_link_rate')
    let n = 0; try { for (; n < 400; n++) await a.call('mini_drop', x.id, n % 2 === 1) } catch (e) { assert.match(e.message, /^LINK_RATE/) } assert.ok(n >= 200 && n < 260, '停在 ' + n)
    await run('delete from public.warmth_link_rate'); const y = await a.put(ab, 'wish', 'wish', { title: '沒有位置', pos: null }); assert.equal(y.pos, 0)
  })

  await step('檢舉帳號：看得到的人，頭像框上自己打的字一起記；看不到的人不會因此知道', async () => {
    const [a, b, c, d] = await crew('框上罵人的', '好友', '路人', '同群的人'); const ab = await pal(a, b); await pal(a, d); const cfg = (v) => J({ frame: { cfg: { name: '框', pal: { a: '#AABBCC' }, text: { on: true, v } } } })
    await a.call('wear', cfg('你真的很討厭')); const S = id(); await a.call('wear_set', S, '一套', cfg('只在這裡罵你')); await a.call('wear_room', ab, 'set', null, S)
    const text = async (who) => { await who.call('report_send', a.id, 'account', null, '騷擾', '', null, false); return one("select evidence ->> 'text' v from public.warmth_link_reports where reporter = $1 and kind = 'account'", who.id) }
    const seen = await text(b); assert.ok(seen.includes('你真的很討厭') && seen.includes('只在這裡罵你'), seen); const other = await text(d); assert.ok(other.includes('你真的很討厭') && !other.includes('只在這裡罵你'), other); assert.equal(await text(c) ?? '', '')
  })

  // 秘密＝斷開之後才改的名字、簽名、狀態、大頭貼。把每一支開放的函式用被封鎖的人的身分、他知道的全部編號叫一遍（叫完就退回），一個字都不能出現
  await step('封鎖之後換的名字、照片、簽名、狀態：把每一支開放的函式都叫一遍也看不到', async () => {
    const [a, b, o] = await crew('原本的名字', '被封鎖的人', '共同好友'); await a.call('profile_set', null, face(7)); const ab = await pal(a, b); await pal(o, a); await pal(o, b)
    await say(a, ab, '一句話'); await say(b, ab, '回一句'); const card = await a.call('send', ab, 'card', '', J({ card: { t: 'person', id: a.id } }), id()).catch(() => null)
    const items = []; for (const [who, app, kind, item] of [[a, 'wish', 'wish', { title: '願望' }], [b, 'wish', 'wish', { title: '願望二' }], [a, 'calendar', 'event', { title: '約', due: new Date(Date.now() + 864e5).toISOString() }], [a, 'todo', 'task', { title: '買票', duty: b.id }], [a, 'memory', 'memory', { title: '那天' }]]) items.push((await who.put(ab, app, kind, item)).id)
    const post = async (p, text) => (await p.call('moment_post', J({ type: 'text', text, see: 'friends' }))); const pa = await post(a, '甲的動態'), pb = await post(b, '乙的動態'), mid = (x) => Number(x.id ?? x.moment?.id ?? x.item?.id)
    await a.call('moment_allow', [b.id], []); await b.call('moment_allow', [a.id], []); await a.call('moment_say', mid(pb), '甲的留言', null, id()); await a.call('moment_like', mid(pb), true); await b.call('moment_say', mid(pa), '乙的留言', null, id())
    await b.call('favorite', (await run('select id from public.warmth_link_messages where room_id = $1', ab)).map((x) => Number(x.id)), true, null)
    await a.call('block', b.id); const marks = ['zq新名字', 'zq新簽名', 'zq新狀態', face('zq').slice(22, 60)]
    await a.call('profile_set', 'zq新名字', face('zq'), 'zq新簽名'); await a.call('mood', 'zq新狀態').catch(() => {}); await a.call('preferences', J({ mood: { text: 'zq新狀態' } })).catch(() => {})
    const uuids = [a.id, b.id, ab, ...items], bigs = (await run('select id from public.warmth_link_messages where room_id = $1 union all select id from public.warmth_link_moments where owner = any ($2)', ab, [a.id, b.id])).map((x) => Number(x.id))
    const words = { p_app: ['calendar', 'wish', 'todo', 'memory'], p_part: ['me', 'chats', 'friends', 'social', 'groups', 'mini', 'memory', 'moments', 'cards', 'outfit', 'den'], p_ref: uuids, p_code: [a.code], p_key: [a.code, a.id, ...bigs.map(String)], p_by: ['auto', 'code', 'member', 'card', 'qr'], p_query: ['原本', 'zq', a.code, '一句'], p_kind: ['all', 'text', 'account', 'photo'], p_tab: ['new', 'friends', 'liked', 'done'] }
    const pool = (name, ty) => ({ uuid: name === 'p_room' ? [ab] : uuids, 'uuid[]': [uuids], bigint: /before|since|after|from|rev|ops|chat|upto|seen/.test(name) ? [0, 9e15] : bigs, 'bigint[]': [bigs], integer: [0, 1, 50], 'integer[]': [[0]], boolean: [true, false], jsonb: ['{}', '[]'], 'text[]': [['x']], text: words[name] || ['list', 'get', 'look', ''] }[ty] ?? (/^timestamp/.test(ty) ? ['2000-01-01', '2100-01-01'] : [null]))
    const fns = await run("select p.proname n, coalesce(p.proargnames, '{}') names, (select coalesce(json_agg(format_type(t, null) order by i), '[]') from unnest(p.proargtypes::oid[]) with ordinality u(t, i)) types, p.pronargdefaults d from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') and p.proname ~ '^warmth_link_' and p.proname !~ '^warmth_link_(begin_turn|send_|party_|direct_|media_put|mini_blob_put|album_put|mini_file_put|call|voice_route)' order by 1")
    const s = await session(b), leaks = new Map(); let done = 0
    for (const f of fns) {
      const ps = f.names.slice(0, f.types.length).map((name, i) => ({ name, must: i < f.types.length - f.d, pool: pool(name, f.types[i]) })), rounds = Math.max(ps.length > 1 ? 6 : 1, ...ps.map((x) => x.pool.length))
      for (let i = 0; i < rounds; i++) {
        const use = ps.filter((x, k) => x.must || (i + k) % 3), args = use.map((x, k) => x.pool[(i + (k ? Math.floor(i / x.pool.length) : 0)) % x.pool.length]); let out
        await s.c.query('begin'); try { out = J((await s.c.query('select public.' + f.n + '(' + use.map((x, k) => x.name + ' => $' + (k + 1)).join(', ') + ') v', args)).rows); done++ } catch (e) { out = e.message } await s.c.query('rollback')
        for (const m of marks) if (out.includes(m) && !J(args).includes(m)) leaks.set(f.n.slice(12) + '：' + m.slice(0, 8), J(args).slice(0, 120) + ' → …' + out.slice(Math.max(0, out.indexOf(m) - 90), out.indexOf(m) + 40))
      }
    }
    assert.ok(done > 300, '真的有叫成功：' + done); assert.deepEqual([...leaks].map((x) => x.join('  ')), [])
  })
})
if (bad.length) { console.log(`\n${bad.length} 項沒過`); process.exitCode = 1 } else console.log('\n全部通過')

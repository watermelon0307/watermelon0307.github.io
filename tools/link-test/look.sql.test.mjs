// 裝扮：逐欄檢查、誰看得到、共用背景、進場、主題工坊、表情包。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, person, session, connect }) => {
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const join = async (name) => {
    const p = await person(name), s = await session(p)
    p.rpc = async (fn, args = {}) => { const k = Object.keys(args); return (await s.c.query(`select public.warmth_link_${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as v`, k.map((x) => (args[x] !== null && typeof args[x] === 'object' && !Array.isArray(args[x]) && !(args[x] instanceof Date) ? JSON.stringify(args[x]) : args[x])))).rows[0].v }
    p.put = async (bytes = 200, mime = 'image/png') => { const m = id(); await p.rpc('media_put', { p_id: m, p_data: `data:${mime};base64,` + Buffer.alloc(bytes, m).toString('base64'), p_info: { w: 96, h: 80 } }); return m }
    p.wear = (look) => p.rpc('outfit_set', { p_patch: look })
    p.saw = () => one('select rev v from warmth_friend_pulse where pid = $1', p.id)
    return p
  }
  const friend = async (x, y) => { await x.call('request', y.code); return (await y.call('respond', (await y.call('requests')).incoming[0].id, true)).room }
  const a = await join('小安'), b = await join('藍瀨'), c = await join('Akira'), d = await join('路人')
  const ab = await friend(a, b); await friend(a, c)
  const uses = async (m) => (await db.query('select ref from warmth_link_media_uses where media = $1 order by ref', [m])).rows.map((r) => r.ref)

  // ---------- 一欄一欄檢查 ----------
  const pic = await a.put(), theirs = await b.put(), song = id()
  await a.rpc('media_put', { p_id: song, p_data: 'data:audio/mp4;base64,' + Buffer.from('la').toString('base64'), p_info: {} })
  const frame = { m: pic, n: '月桂', k: 1320, c: ['#c9dbd2', '#4e7a62'] }
  const full = { bubble: { k: 'letter', c: '#c9daec', l: '#8fa9c4', r: 14, t: 'tail' }, them: { k: 'plain', c: null }, enter: { k: 'leaf', t: '來了' }, bg: { k: 'photo', m: pic, blur: 6, dim: 30 }, frame, pixel: 'p1' + '0'.repeat(20), acc: '#5b7c99' }
  let o = await a.wear(full)
  assert.deepEqual(o.look, { ...full, them: { k: 'plain' } }); assert.equal(o.rev, 1); assert.deepEqual(await uses(pic), ['look:' + a.id])
  assert.equal((await a.wear({ bubble: full.bubble })).rev, 1, '沒有變就不用再通知大家')
  const bad = [
    [{ hat: 1 }, 'LINK_BAD'], [{ bubble: { ...full.bubble, css: 'x' } }, 'LINK_BAD'], [{ bubble: { k: 'letter', c: 'red' } }, 'LINK_BAD'], [{ bubble: { k: 'letter', c: '#fff;background:url(//x)' } }, 'LINK_BAD'],
    [{ bubble: { k: 'url(x)' } }, 'LINK_BAD'], [{ bubble: { k: 'letter', r: 900 } }, 'LINK_BAD'], [{ bubble: { k: 'letter', r: '4px' } }, 'LINK_BAD'], [{ bubble: { k: 'letter', t: 'x' } }, 'LINK_BAD'], [{ bubble: 'letter' }, 'LINK_BAD'], [{ bubble: [1] }, 'LINK_BAD'],
    [{ bg: { k: 'photo', m: 'https://example.com/a.png' } }, 'LINK_BAD'], [{ bg: { k: 'photo', m: theirs } }, 'LINK_BAD'], [{ bg: { k: 'photo', m: song } }, 'LINK_BAD'], [{ bg: { k: 'photo', m: id() } }, 'LINK_BAD'], [{ bg: { k: 'photo' } }, 'LINK_BAD'], [{ bg: { k: 'hills', m: pic } }, 'LINK_BAD'], [{ bg: { k: 'photo', m: pic, blur: 99 } }, 'LINK_BAD'], [{ bg: { k: 'hills', url: 'x' } }, 'LINK_BAD'],
    [{ frame: { ...frame, c: ['#c9dbd2', 'url(x)'] } }, 'LINK_BAD'], [{ frame: { ...frame, k: 9 } }, 'LINK_BAD'], [{ frame: { ...frame, s: [1, 2, 3] } }, 'LINK_BAD'], [{ frame: { ...frame, s: [1, 2, 3, 4, 5, 'x'] } }, 'LINK_BAD'], [{ frame: { ...frame, m: theirs } }, 'LINK_BAD'], [{ frame: { ...frame, svg: '<svg>' } }, 'LINK_BAD'],
    [{ enter: { k: 'leaf', t: '傳裸照' } }, 'LINK_SAFETY'], [{ enter: { k: '<b>' } }, 'LINK_BAD'], [{ pixel: 'p1<script>' }, 'LINK_BAD'], [{ pixel: { a: 1 } }, 'LINK_BAD'], [{ acc: 'var(--x)' }, 'LINK_BAD'], [{ acc: 12 }, 'LINK_BAD'], [{ frame: { ...frame, s: Array(4000).fill(1) } }, 'LINK_TOO_BIG'], [[1], 'LINK_BAD']
  ]
  for (const [look, code] of bad) await fails(a.rpc('outfit_set', { p_patch: Array.isArray(look) ? JSON.stringify(look) : look }), code)
  await fails(a.rpc('outfit_set', { p_patch: null }), 'LINK_BAD'); await fails(a.wear({ frame: { ...frame, m: await a.put(70000) } }), 'LINK_BAD')
  assert.deepEqual((await a.rpc('outfit')).look, o.look, '被退回的一個字都沒有存進去')
  assert.equal((await a.wear({ enter: { k: 'leaf', t: '一二三四五六七八九十一二三四' } })).look.enter.t.length, 12)
  o = await a.wear({ bg: { k: 'hills', c: '#a9b88f' }, acc: null }); assert.deepEqual(o.look.bg, { k: 'hills', c: '#a9b88f' }); assert.ok(!('acc' in o.look))
  ok(`裝扮逐欄檢查：${bad.length + 2} 種不對的都退回，網址、CSS、別人的圖、看不懂的欄位進不去`)

  // ---------- 誰看得到 ----------
  const seen = async (p, ...who) => (await p.rpc('wears', { p_ids: who.map((x) => x.id) })).people
  let w = (await seen(b, a))[0]; assert.deepEqual(Object.keys(w).sort(), ['bubble', 'enter', 'frame', 'id', 'pixel', 'v']); assert.equal(w.frame.n, '月桂')
  assert.deepEqual(Object.keys((await seen(d, a))[0]).sort(), ['frame', 'id', 'pixel', 'v'], '不認識的人只看得到頭像框和像素形象')
  const e = await join('小白'); await friend(d, e); const g = (await d.call('group_create', '一起的', [e.id])).room, invite = async (p) => db.query('insert into warmth_link_members(room_id, user_id) values ($1, $2)', [g, p.id])
  await invite(a); assert.ok((await seen(d, a))[0].bubble, '同一個聊天室的人看得到氣泡')
  assert.deepEqual(await seen(b, d), [], '沒有裝扮就沒有這一列'); assert.deepEqual((await b.rpc('wears', { p_ids: [id()] })).people, [])
  await b.wear({ frame: { ...frame, m: theirs } }); await d.wear({ frame: { ...frame, m: await d.put() }, enter: { k: 'ink' } })
  await d.call('block', a.id); assert.deepEqual(await seen(a, d), [], '封鎖的人跟沒有裝扮的人一樣'); assert.deepEqual(await seen(d, a), []); assert.equal((await seen(a, a)).length, 1); await d.call('unblock', a.id)
  assert.deepEqual((await seen(a, b, a)).map((x) => x.id).sort(), [a.id, b.id].sort()); await fails(a.rpc('wears', { p_ids: Array.from({ length: 61 }, () => id()) }), 'LINK_BAD')
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)')
  const guard = (p, on) => db.query(on ? `insert into public.warmth_caps values ($1,'{"minor":true}') on conflict (user_id) do update set caps = excluded.caps` : 'delete from public.warmth_caps where user_id = $1', [p.uid])
  await guard(a, true); assert.deepEqual(await seen(e, c), []); const far = await join('遠的人'); assert.deepEqual(await seen(far, a), [], '保護中的帳號，不認識的人什麼都看不到'); assert.ok((await seen(b, a))[0].bubble, '好友照樣看得到'); await guard(a, false)
  const before = await b.saw(); await a.wear({ bubble: { k: 'plain' } }); assert.ok(await b.saw() > before, '換氣泡會通知好友'); const quiet = await b.saw(); await a.wear({ them: { k: 'line' } }); assert.equal(await b.saw(), quiet, '只有自己看得到的不用通知')
  ok('好友和同一個聊天室的人看得到全部；陌生人只看得到頭像框；封鎖、沒有這個人、沒有裝扮，回應一模一樣')

  // ---------- 只有這個聊天室 ----------
  const shot = await a.put(); let r = await a.rpc('outfit_room', { p_room: ab, p_patch: { bg: { k: 'photo', m: shot }, bubble: { k: 'memo' } } })
  assert.equal(r.mine.bg.m, shot); assert.deepEqual(await uses(shot), [`lookr:${ab}:${a.id}`]); assert.deepEqual((await b.rpc('outfit_room', { p_room: ab })).mine, {}, '我自己設的只影響我')
  await fails(a.rpc('outfit_room', { p_room: ab, p_patch: { frame } }), 'LINK_BAD'); await fails(d.rpc('outfit_room', { p_room: ab }), 'LINK_FORBIDDEN'); await fails(d.rpc('outfit_room', { p_room: ab, p_patch: { bubble: { k: 'memo' } } }), 'LINK_FORBIDDEN')
  assert.deepEqual((await a.rpc('outfit_room', { p_room: ab, p_patch: { bg: null, bubble: null } })).mine, {}); assert.deepEqual(await uses(shot), [])

  // ---------- 兩個人用同一張 ----------
  const sea = await a.put(); await b.rpc('outfit_room', { p_room: ab, p_patch: { bg: { k: 'hills' }, them: { k: 'line' } } })
  r = await a.rpc('backdrop', { p_room: ab, p_action: 'ask', p_look: { bg: { k: 'photo', m: sea, dim: 10 }, name: '那天的海' } })
  assert.equal(r.shared, null); assert.equal(r.ask.mine, true); assert.equal((await b.rpc('outfit_room', { p_room: ab })).ask.look.name, '那天的海'); assert.equal((await b.rpc('outfit_room', { p_room: ab })).ask.mine, false)
  await fails(a.rpc('backdrop', { p_room: ab, p_action: 'yes' }), 'LINK_TOO_LATE'); await fails(b.rpc('backdrop', { p_room: ab, p_action: 'cancel' }), 'LINK_TOO_LATE'); await fails(b.rpc('backdrop', { p_room: ab, p_action: 'ask', p_look: { bg: { k: 'hills' } } }), 'LINK_TOO_LATE'); await fails(d.rpc('backdrop', { p_room: ab, p_action: 'yes' }), 'LINK_FORBIDDEN')
  await fails(a.rpc('backdrop', { p_room: ab, p_action: 'ask', p_look: { bg: { k: 'photo', m: theirs } } }), 'LINK_BAD'); await fails(a.rpc('backdrop', { p_room: ab, p_action: 'ask', p_look: { name: 'x' } }), 'LINK_BAD'); await fails(a.rpc('backdrop', { p_room: g, p_action: 'ask', p_look: { bg: { k: 'hills' } } }), 'LINK_BAD')
  r = await b.rpc('backdrop', { p_room: ab, p_action: 'yes' }); assert.equal(r.shared.look.bg.m, sea); assert.equal(r.shared.by, a.id); assert.equal(r.ask, null); assert.deepEqual(r.mine, { them: { k: 'line' } }, '答應了，自己原本那一張先收起來')
  assert.deepEqual((await a.rpc('outfit_room', { p_room: ab })).shared.look, r.shared.look); assert.deepEqual(await uses(sea), ['drop:' + ab])
  const next = await b.put(); await b.rpc('backdrop', { p_room: ab, p_action: 'ask', p_look: { bg: { k: 'photo', m: next } } }); assert.equal((await a.rpc('outfit_room', { p_room: ab })).shared.look.bg.m, sea, '還沒答應之前用的還是原來那一張')
  await a.rpc('backdrop', { p_room: ab, p_action: 'no' }); assert.deepEqual(await uses(next), []); assert.equal((await b.rpc('outfit_room', { p_room: ab })).ask, null)
  const ac = (await a.call('rooms')).rooms.find((x) => x.peer?.id === c.id).id; await a.rpc('backdrop', { p_room: ac, p_action: 'ask', p_look: { bg: { k: 'hills' } } }); await c.rpc('backdrop', { p_room: ac, p_action: 'yes' }); await a.rpc('backdrop', { p_room: ac, p_action: 'ask', p_look: { bg: { k: 'linen' } } })
  await c.call('block', a.id); r = await a.rpc('outfit_room', { p_room: ac }); assert.equal(r.shared, null); assert.equal(r.ask, null); assert.equal(r.can, false); await fails(a.rpc('backdrop', { p_room: ac, p_action: 'ask', p_look: { bg: { k: 'hills' } } }), 'LINK_FORBIDDEN'); await c.call('unblock', a.id)
  assert.equal((await b.rpc('backdrop', { p_room: ab, p_action: 'off' })).shared, null); assert.deepEqual(await uses(sea), [])
  const lines = (await a.call('messages', ab)).messages?.filter((m) => m.kind === 'system').map((m) => m.body) || []; assert.ok(lines.some((x) => x.includes('提議兩個人用同一張聊天背景')) && lines.some((x) => x.includes('換回自己的聊天背景')), JSON.stringify(lines))
  ok('背景：自己設的只影響自己；共用的要對方答應，任一邊可以換回來，封鎖之後看不到')

  // ---------- 進場 ----------
  await a.wear({ enter: { k: 'leaf', t: '我來了' } }); assert.equal((await a.rpc('enter', { p_room: ab })).on, false, '隱身的人沒有進場')
  await a.rpc('privacy', { p_options: { presence: 'online' } }); const tick = await b.saw()
  assert.equal((await a.rpc('enter', { p_room: ab })).on, true); assert.ok(await b.saw() > tick); assert.equal((await a.rpc('enter', { p_room: ab })).on, false, '十分鐘內只有一次')
  r = (await b.rpc('enters', { p_room: ab })).people; assert.equal(r.length, 1); assert.deepEqual(r[0].enter, { k: 'leaf', t: '我來了' }); assert.deepEqual((await a.rpc('enters', { p_room: ab })).people, [], '自己看不到自己的')
  await fails(d.rpc('enters', { p_room: ab }), 'LINK_FORBIDDEN'); await fails(d.rpc('enter', { p_room: ab }), 'LINK_FORBIDDEN')
  await db.query(`update warmth_link_entrances set at = now() - interval '30 seconds'`); assert.deepEqual((await b.rpc('enters', { p_room: ab })).people, [], '晚到的人不會看到補播')
  await db.query(`update warmth_link_entrances set at = now() - interval '11 minutes'`); assert.equal((await a.rpc('enter', { p_room: ab })).on, true); assert.equal((await b.rpc('enter', { p_room: ab })).on, false, '沒有設就沒有')
  await db.query(`update warmth_link_entrances set at = now()`); assert.equal((await b.rpc('enters', { p_room: ab })).people.length, 1); await db.query('insert into warmth_link_blocks(user_id, blocked_id) values ($1,$2)', [a.id, b.id]); assert.deepEqual((await b.rpc('enters', { p_room: ab })).people, []); await db.query('delete from warmth_link_blocks')
  ok('進場：隱身不送、十分鐘一次、只給正開著的人、封鎖看不到')

  // ---------- 主題 ----------
  const t1 = id(), wall = await a.put(5000), cover = await a.put(3000), look = { bubble: { k: 'letter', c: '#c9daec' }, bg: { k: 'photo', m: wall }, frame, enter: { k: 'ink', t: '看海' }, acc: '#3f6d8c' }
  let t = await a.rpc('theme_save', { p_id: t1, p_name: '  海邊  ', p_look: look }); assert.equal(t.name, '海邊'); assert.equal(t.who, 'me'); assert.equal(t.pass, undefined, '只有自己看得到的不能傳給別人'); assert.deepEqual((await uses(wall)), ['theme:' + t1])
  for (const x of [{}, { them: { k: 'line' } }, { pixel: 'p1' + '0'.repeat(20) }, { bg: { k: 'photo', m: theirs } }, { bubble: { k: 'a b' } }]) await fails(a.rpc('theme_save', { p_id: id(), p_name: '壞的', p_look: x }), 'LINK_BAD')
  await fails(a.rpc('theme_save', { p_id: id(), p_name: '', p_look: look }), 'LINK_BAD'); await fails(b.rpc('theme_save', { p_id: t1, p_name: '搶走', p_look: { bubble: { k: 'line' } } }), 'LINK_NOT_FOUND')
  await fails(b.rpc('theme', { p_id: t1 }), 'LINK_NOT_FOUND'); await fails(b.rpc('theme_use', { p_id: t1 }), 'LINK_NOT_FOUND'); await fails(one('select public.warmth_link__card_theme($1,$2,$3) v', a.id, ab, JSON.stringify({ id: t1 })), 'LINK_FORBIDDEN')
  await fails(b.rpc('theme_share', { p_id: t1, p_who: 'all' }), 'LINK_NOT_FOUND'); await fails(a.rpc('theme_share', { p_id: t1, p_who: 'world' }), 'LINK_BAD'); await fails(a.rpc('theme_share', { p_id: t1, p_who: 'all', p_cover: theirs }), 'LINK_BAD')
  t = await a.rpc('theme_share', { p_id: t1, p_who: 'friends', p_cover: cover }); assert.equal(t.cover, cover); assert.equal(t.pass, true); assert.equal((await b.rpc('theme', { p_id: t1 })).pass, undefined, '只給好友看的，朋友不能再轉出去'); assert.deepEqual((await b.rpc('themes', { p_tab: 'friends' })).items.map((x) => x.name), ['海邊']); assert.deepEqual((await d.rpc('themes', { p_tab: 'all' })).items, []); await fails(d.rpc('theme', { p_id: t1 }), 'LINK_NOT_FOUND')
  await fails(one('select public.warmth_link__card_theme($1,$2,$3) v', b.id, ab, JSON.stringify({ id: t1 })), 'LINK_FORBIDDEN')
  await a.rpc('theme_share', { p_id: t1, p_who: 'all' }); assert.equal((await d.rpc('themes', { p_tab: 'all' })).items[0].by.nickname, '小安'); assert.equal((await d.rpc('theme', { p_id: t1 })).pass, true)
  const card = await one('select public.warmth_link__card_theme($1,$2,$3) v', d.id, g, JSON.stringify({ id: t1, title: '假的' })); assert.deepEqual(card, { id: t1, title: '海邊', sub: '小安 的主題', cover, body: '[主題] 海邊' })
  assert.deepEqual((await d.rpc('themes', { p_tab: 'all', p_q: '海' })).items.length, 1); assert.deepEqual((await d.rpc('themes', { p_tab: 'all', p_q: '%' })).items, [], '搜尋裡的 % 就是 %'); assert.deepEqual((await d.rpc('themes', { p_tab: 'all', p_q: '小安' })).items.length, 1)
  assert.deepEqual(await d.rpc('theme_like', { p_id: t1 }), { liked: true, likes: 1 }); await d.rpc('theme_like', { p_id: t1 }); assert.equal((await a.rpc('theme', { p_id: t1 })).likes, 1); await fails(a.rpc('theme_like', { p_id: t1 }), 'LINK_BAD'); assert.equal((await d.rpc('themes', { p_tab: 'liked' })).items.length, 1)

  const rich = await d.rpc('theme_use', { p_id: t1 }); assert.equal(rich.look.bubble.k, 'letter'); assert.notEqual(rich.look.bg.m, wall, '圖片複製成自己的'); assert.equal((await d.rpc('media', { p_id: rich.look.bg.m })).size, 5000)
  const again = await d.rpc('theme_use', { p_id: t1, p_parts: ['bg'] }); assert.equal(again.look.bg.m, rich.look.bg.m, '同一張只複製一次'); assert.equal((await a.rpc('theme', { p_id: t1 })).uses, 1)
  r = await b.rpc('theme_use', { p_id: t1, p_to: 'room', p_room: ab }); assert.deepEqual(Object.keys(r.mine).sort(), ['acc', 'bg', 'bubble', 'them']); assert.equal((await b.rpc('outfit')).look.bubble, undefined)
  r = await b.rpc('theme_use', { p_id: t1, p_to: 'both', p_room: ab }); assert.equal(r.ask.look.name, '海邊'); assert.equal((await a.rpc('backdrop', { p_room: ab, p_action: 'yes' })).shared.look.bubble.k, 'letter')
  await fails(d.rpc('theme_use', { p_id: t1, p_to: 'room', p_room: ab }), 'LINK_FORBIDDEN'); await fails(b.rpc('theme_use', { p_id: t1, p_parts: ['nothing'] }), 'LINK_BAD')

  const t2 = id(); t = await d.rpc('theme_copy', { p_id: t1, p_new: t2 }); assert.equal(t.who, 'me'); assert.deepEqual(t.from, { id: t1, name: '海邊', by: { id: a.id, nickname: '小安' } }); assert.equal((await d.rpc('theme_copy', { p_id: t1, p_new: t2 })).id, t2)
  await d.rpc('theme_save', { p_id: t2, p_name: '夜裡的海', p_look: { ...t.look, acc: '#223344' } }); await d.rpc('theme_share', { p_id: t2, p_who: 'all' }); await a.rpc('theme_share', { p_id: t1, p_who: 'friends' })
  assert.deepEqual((await d.rpc('theme', { p_id: t2 })).from, { name: '海邊' }, '看不到原作的人只知道名字'); assert.equal((await b.rpc('theme', { p_id: t2 })).from.by.nickname, '小安'); assert.equal((await d.rpc('outfit')).look.bg.m, rich.look.bg.m, '原作收回，用過的人不受影響')
  await a.rpc('theme_share', { p_id: t1, p_who: 'all' }); await d.call('block', a.id); assert.deepEqual((await d.rpc('themes', { p_tab: 'all' })).items.map((x) => x.id), [t2]); await fails(d.rpc('theme', { p_id: t1 }), 'LINK_NOT_FOUND'); await fails(a.rpc('theme', { p_id: t2 }), 'LINK_NOT_FOUND'); await d.call('unblock', a.id)

  await guard(a, true); assert.ok(!(await d.rpc('themes', { p_tab: 'all' })).items.some((x) => x.id === t1), '保護中的帳號選所有人也只到好友'); assert.ok((await b.rpc('themes', { p_tab: 'all' })).items.some((x) => x.id === t1)); await fails(d.rpc('theme', { p_id: t1 }), 'LINK_NOT_FOUND'); await guard(a, false)
  // 改了樣子，舊封面不算數；翻頁不重複
  assert.equal((await a.rpc('theme_save', { p_id: t1, p_name: '海邊', p_look: { ...look, acc: '#112233' } })).cover, undefined); for (let i = 0; i < 6; i++) { const x = id(); await a.rpc('theme_save', { p_id: x, p_name: '紙 ' + i, p_look: { bubble: { k: 'plain' } } }); await a.rpc('theme_share', { p_id: x, p_who: 'all' }) }
  const p1 = await c.rpc('themes', { p_tab: 'all', p_limit: 5 }), p2 = await c.rpc('themes', { p_tab: 'all', p_limit: 5, p_before: p1.items.at(-1).k }); assert.equal(p1.more, true); assert.equal(p2.more, false); assert.equal(new Set([...p1.items, ...p2.items].map((x) => x.id)).size, 8)
  // 檢舉與收起來
  const proof = await one('select public.warmth_link__evidence_theme($1,$2) v', c.id, t1); assert.equal(proof.target, a.id); assert.equal(proof.evidence.name, '海邊'); await fails(one('select public.warmth_link__evidence_theme($1,$2) v', c.id, 'x'), 'LINK_NOT_FOUND')
  await one('select public.warmth_link__hide_theme($1) v', t1); await fails(c.rpc('theme', { p_id: t1 }), 'LINK_NOT_FOUND'); assert.equal((await a.rpc('theme', { p_id: t1 })).held, true); await fails(a.rpc('theme_share', { p_id: t1, p_who: 'all' }), 'LINK_FORBIDDEN'); assert.equal((await a.rpc('theme_share', { p_id: t1, p_who: 'me' })).who, 'me')
  // 刪掉可以復原，清掉之後圖也放掉
  await a.rpc('theme_drop', { p_id: t1 }); await fails(a.rpc('theme', { p_id: t1 }), 'LINK_NOT_FOUND'); await a.rpc('theme_drop', { p_id: t1, p_back: true }); assert.equal((await a.rpc('theme', { p_id: t1 })).name, '海邊'); await a.rpc('theme_drop', { p_id: t1 })
  await db.query(`update warmth_link_themes set gone_at = now() - interval '2 hours' where id = $1`, [t1]); await one('select public.warmth_link__outfit_sweep() v'); assert.deepEqual(await uses(wall), []); await fails(a.rpc('theme_drop', { p_id: t1, p_back: true }), 'LINK_TOO_LATE'); assert.deepEqual((await d.rpc('theme', { p_id: t2 })).from, { name: '海邊' })
  for (let i = 0; i < 24; i++) await a.rpc('theme_save', { p_id: id(), p_name: 'n' + i, p_look: { bubble: { k: 'plain' } } }); await fails(a.rpc('theme_save', { p_id: id(), p_name: '滿了', p_look: { bubble: { k: 'plain' } } }), 'LINK_LIMIT')
  ok('主題：存、發布、搜尋、喜歡、套用、複製附出處、檢舉收起、刪除復原；圖片複製成自己的，權限跟著 __sees')

  // ---------- 表情包 ----------
  const k1 = id(), k2 = id(), s1 = id(), s2 = id(), m1 = await a.put(), m2 = await a.put(); await a.rpc('sticker_pack_save', { p_id: k1, p_name: '貓' }); await a.rpc('sticker_pack_save', { p_id: k2, p_name: '吃飯' })
  await a.rpc('sticker_add', { p_id: s1, p_pack: k1, p_media: m1, p_name: '睡著' }); await a.rpc('sticker_add', { p_id: s1, p_pack: k1, p_media: m1 }); r = await a.rpc('sticker_add', { p_id: s2, p_pack: k1, p_media: m2 }); assert.deepEqual(r.packs[0].items.map((x) => [x.id, x.name, x.w]), [[s1, '睡著', 96], [s2, '', 96]])
  await fails(b.rpc('sticker_add', { p_id: id(), p_pack: k1, p_media: theirs }), 'LINK_NOT_FOUND'); await fails(a.rpc('sticker_add', { p_id: id(), p_pack: k1, p_media: theirs }), 'LINK_BAD'); await fails(b.rpc('sticker_set', { p_id: s1, p_name: 'x' }), 'LINK_NOT_FOUND'); await fails(b.rpc('sticker_pack_save', { p_id: k1, p_name: 'x' }), 'LINK_NOT_FOUND'); assert.deepEqual((await b.rpc('sticker_packs')).packs, [])
  assert.deepEqual((await a.rpc('sticker_order', { p_ids: [s2, s1], p_pack: k1 })).packs[0].items.map((x) => x.id), [s2, s1]); assert.deepEqual((await a.rpc('sticker_order', { p_ids: [k2, k1] })).packs.map((x) => x.name), ['吃飯', '貓'])
  r = await a.rpc('sticker_set', { p_id: s1, p_name: '睡很久', p_pack: k2 }); assert.equal(r.packs[0].items[0].name, '睡很久'); r = await a.rpc('sticker_drop', { p_ids: [s1] }); assert.equal(r.packs[0].items.length, 0); r = await a.rpc('sticker_drop', { p_ids: [s1], p_back: true }); assert.equal(r.packs[0].items.length, 1)
  await b.rpc('sticker_drop', { p_ids: [s1] }); assert.equal((await a.rpc('sticker_packs')).packs[0].items.length, 1, '別人刪不掉'); r = await a.rpc('sticker_pack_drop', { p_id: k2 }); assert.equal(r.packs.length, 1); assert.equal((await a.rpc('sticker_pack_drop', { p_id: k2, p_back: true })).packs.length, 2)
  await db.query(`insert into warmth_link_stickers(id, pack, media, pos) select gen_random_uuid(), $1, $2, n from generate_series(10, 48) n`, [k1, m2]); await fails(a.rpc('sticker_add', { p_id: id(), p_pack: k1, p_media: m1 }), 'LINK_LIMIT')
  for (let i = 0; i < 18; i++) await a.rpc('sticker_pack_save', { p_id: id(), p_name: '包' + i }); await fails(a.rpc('sticker_pack_save', { p_id: id(), p_name: '太多' }), 'LINK_LIMIT')
  await db.query('delete from warmth_link_sticker_packs where id = $1', [k2]); assert.ok(!(await uses(m1)).includes('sticker:' + s1))
  ok('表情包：新增、改名、搬、排序、刪除復原，上限 20 包 40 張，別人碰不到')

  // ---------- 同時按、離開 ----------
  const [x1, x2] = [await connect(), await connect()]
  for (const x of [x1, x2]) { await x.query("select set_config('request.jwt.claim.sub',$1,false)", [b.uid]); await x.query('set role authenticated') }
  await Promise.all([x1.query(`select public.warmth_link_outfit_set('{"acc":"#111111"}')`), x2.query(`select public.warmth_link_outfit_set('{"bubble":{"k":"memo"}}')`)]); o = (await b.rpc('outfit')).look; assert.equal(o.acc, '#111111'); assert.equal(o.bubble.k, 'memo', '兩台同時改不同的欄位，都留下來')
  await db.query('delete from warmth_link_profiles where id = $1', [d.id]); assert.equal(await one('select count(*)::int v from warmth_link_themes where owner = $1', d.id), 0); assert.equal(await one(`select count(*)::int v from warmth_link_media_uses where ref like '%' || $1::text || '%'`, d.id), 0)
  ok('兩台裝置同時改不會互相蓋掉；帳號刪除，裝扮、主題、圖片一起清掉')

  // ---------- 再跑一次這個檔案 ----------
  const TABLES = ['outfits', 'outfit_rooms', 'backdrops', 'entrances', 'themes', 'theme_likes', 'theme_uses', 'sticker_packs', 'stickers', 'media_uses'], count = async () => Promise.all(TABLES.map((x) => one(`select count(*)::int v from public.warmth_link_${x}`)))
  const c0 = await count(), look0 = await a.rpc('outfit'); assert.ok(c0.filter(Boolean).length > 5); for (let i = 0; i < 2; i++) await db.query(await readFile(new URL('../../supabase/migrations/20270328_warmth_link_look.sql', import.meta.url), 'utf8'))
  assert.deepEqual(await count(), c0); assert.deepEqual((await a.rpc('outfit')).look, look0.look); assert.ok((await a.rpc('outfit_room', { p_room: ab })).now); assert.equal((await a.rpc('sticker_packs')).packs.length > 0, true)
  ok('同一個檔案再跑兩次，資料一筆都沒有動')
})
console.log('look.sql ok')

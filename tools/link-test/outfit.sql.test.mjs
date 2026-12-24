// 社交裝扮：穿什麼、誰看得到、節日領取、聊天室背景與邀請、多套與自動換、表情包、主題工坊、匯出。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270414_warmth_link_outfit.sql', async ({ db, person, load }) => {
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')"); await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.includes(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), z = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const ab = await pal(a, b), ac = await pal(a, c), J = JSON.stringify
  const wear = (who, p, tz = null) => who.call('wear', J(p), tz), worn = async (who, ids, room = null) => who.call('worn', `{${ids.join(',')}}`, room)
  const card = (who, room, x) => who.call('send', room, 'card', '', J({ card: x }), id()), calm = () => db.query("delete from public.warmth_link_rate")
  const photo = async (who, size = 1000, mime = 'image/png') => { const x = id(); await db.query('insert into public.warmth_link_media(id, owner, name, mime, size, parts, have) values ($1,$2,$3,$4,$5,1,1)', [x, who.id, 'x', mime, size]); return x }

  // ---------- 穿上、脫掉、怪值 ----------
  const bub = { mi: '#BFD9F2', miInk: '#1E3550', r: 20, tail: 'corner' }
  let o = await wear(a, { frame: { src: 'sweet-9-2', style: 'x' }, bub: { ...bub, css: 'position:fixed', r: 999 }, bg: { k: 'wall', id: 'moon' }, enter: 'snow', acc: '#7C93C8', junk: 1 })
  assert.deepEqual(o.now.frame, { src: 'sweet-9-2' }); assert.equal(o.now.bub.css, undefined); assert.notEqual(o.now.bub.r, 999); assert.equal(o.now.junk, undefined)
  o = await wear(a, { enter: null, bub }); assert.equal(o.now.enter, undefined); assert.equal(o.now.bg.id, 'moon', '沒提到的不動')
  await fails(wear(a, { frame: { cfg: { name: 'x', text: { v: 'url(https://evil.example)' } } } }), 'LINK_BAD'); await fails(wear(a, { bg: { k: 'img', id: await photo(b) } }), 'LINK_NOT_FOUND')
  ok('只留固定欄位：樣式、網址、越界的數字都進不來；別人的照片不能拿來當背景')

  // ---------- 誰看得到 ----------
  let w = await worn(b, [a.id, z.id]); assert.equal(w.people[a.id].frame.src, 'sweet-9-2'); assert.equal(w.people[a.id].bg, undefined, '背景只有自己看得到'); assert.equal(w.people[z.id], undefined)
  assert.deepEqual((await worn(z, [a.id])).people, {}); assert.deepEqual((await worn(c, [b.id])).people, {}, '朋友的朋友不算'); await fails(worn(z, [a.id], ab), 'LINK_')
  // 剛找到、還沒加的人：名片上看得到他的頭像框與名片色；兩天後、或他把我封鎖了，就跟路人一樣
  const y = await person('剛找到的'); await y.call('lookup', 'auto', (await a.call('hello')).handle); w = (await worn(y, [a.id])).people[a.id]; assert.deepEqual([w.frame.src, w.bg], ['sweet-9-2', undefined]); assert.deepEqual((await worn(a, [y.id])).people, {}, '他找到我，不代表我看得到他')
  const seen = (days) => db.query("update public.warmth_link_looks set at = now() - $2 * interval '1 day' where viewer = $1", [y.id, days]); await seen(3); assert.deepEqual((await worn(y, [a.id])).people, {}); await seen(0); assert.ok((await worn(y, [a.id])).people[a.id]); await db.query('insert into public.warmth_link_blocks(user_id, blocked_id) values ($1, $2)', [a.id, y.id]); assert.deepEqual((await worn(y, [a.id])).people, {})
  const d = await person('小滿'); await pal(d, a); assert.ok((await worn(d, [a.id])).people[a.id]); await a.call('block', d.id); assert.deepEqual((await worn(a, [d.id])).people, {}); assert.deepEqual((await worn(d, [a.id])).people, {})
  ok('好友、同聊天室、剛找到還沒加的人看得到；路人、朋友的朋友、互相封鎖的看不到')

  // ---------- 節日 ----------
  const fest = (k, d, birth = null) => one('select public.warmth_link__fest($1, $2::date, $3) v', k, d, birth)
  assert.ok(await fest('xmas', '2027-12-25')); assert.equal(await fest('xmas', '2027-07-01'), null); assert.ok(await fest('qixi', '2027-08-08')); assert.ok(await fest('spring', '2027-02-06')); assert.ok(await fest('birthday', '2027-05-06', '05-06')); assert.equal(await fest('birthday', '2027-05-06'), null)
  const open = (await a.call('outfit')).open, shut = ['newyear', 'spring', 'valentine', 'sakura', 'qixi', 'halloween', 'xmas'].find((k) => !open[k]); await fails(a.call('fest_claim', shut), 'LINK_GONE'); await fails(wear(a, { frame: { fest: shut } }), 'LINK_FORBIDDEN'); await fails(a.call('fest_claim', 'nope'), 'LINK_NOT_FOUND')
  const md = await one("select to_char((now() at time zone 'Asia/Taipei')::date, 'MM-DD') v"); o = await a.call('wear_birth', md, 'Asia/Taipei'); assert.ok(o.open.birthday); o = await a.call('fest_claim', 'birthday'); assert.ok(o.gifts.includes('birthday')); await a.call('fest_claim', 'birthday')
  o = await wear(a, { frame: { fest: 'birthday' } }); assert.equal(o.now.frame.fest, 'birthday'); await fails(a.call('wear_birth', '01-02', null), 'LINK_LIMIT'); await fails(b.call('wear_birth', '02-31', null), 'LINK_BAD')
  ok('節日框只有那幾天能領，沒領的戴不上；生日 300 天只能改一次')

  // ---------- 多套、綁聊天室、自動換 ----------
  await wear(a, { frame: { src: 'sweet-9-2' }, bub }); const S1 = id(), S2 = id(); await a.call('wear_set', S1, '上班', J({ frame: { src: 'cyber-1-0' }, bub })); await a.call('wear_set', S2, '夜裡', J({ bub: { ...bub, mi: '#33486E' } }))
  await a.call('wear_room', ab, 'set', null, S1); assert.equal((await worn(b, [a.id], ab)).people[a.id].frame.src, 'cyber-1-0'); assert.equal((await worn(c, [a.id], ac)).people[a.id].frame.src, 'sweet-9-2', '別的聊天室不受影響')
  await fails(b.call('wear_room', ab, 'set', null, S1), 'LINK_NOT_FOUND'); await fails(z.call('wear_room', ab, 'bg', J({ k: 'wall', id: 'moon' }), null), 'LINK_'); await fails(b.call('wear_set', S1, '搶走', J({ bub })), 'LINK_NOT_FOUND')
  const hm = await one("select to_char(now() at time zone 'Asia/Taipei', 'HH24:MI') v"), add = (m) => { const t = (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) + m + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') }
  await a.call('wear_auto', J({ on: true, day: S1, night: S2, from: add(-60), to: add(60) }), 'Asia/Taipei'); assert.equal((await worn(c, [a.id])).people[a.id].frame.src, 'cyber-1-0')
  o = await a.call('wear_auto', J({ on: true, day: S1, night: S2, from: add(60), to: add(-60) }), 'Asia/Taipei'); assert.equal(o.now.bub.mi, '#33486E', '跨過半夜也算得對'); await fails(a.call('wear_auto', J({ on: true, day: S1 }), null), 'LINK_BAD')
  o = await wear(a, { enter: 'leaf' }); assert.equal(o.auto.on, false); assert.equal(o.now.bub.mi, '#33486E', '自己換了就停掉自動，其他照現在看到的')
  await a.call('wear_set_drop', S1); assert.equal((await worn(b, [a.id], ab)).people[a.id].frame, undefined, '套裝刪掉，聊天室回到平常的樣子')
  await calm(); for (let i = 0; i < 11; i++) await a.call('wear_set', id(), '第' + i, J({ bub })); await fails(a.call('wear_set', id(), '太多', J({ bub })), 'LINK_LIMIT')
  ok('一套可以只在某個聊天室穿；白天晚上照時區自動換；最多 12 套')

  // ---------- 聊天室背景與邀請 ----------
  await fails(card(a, ab, { t: 'backdrop' }), 'LINK_BAD'); await a.call('wear_room', ab, 'bg', J({ k: 'wall', id: 'mist' }), null).catch(() => {}); await a.call('wear_room', ab, 'bg', null, null); await fails(card(a, ab, { t: 'backdrop', bg: { k: 'wall', id: 'fake' } }), 'LINK_BAD')   // 沒選背景、選了又拿掉，都不能邀請
  const P = await photo(a); await a.call('wear_room', ab, 'bg', J({ k: 'img', id: P, dim: 30 }), null); assert.equal((await worn(b, [], ab)).room.bg, null, '只有我換，對方不會跟著變'); assert.equal((await worn(a, [], ab)).room.own, true)
  await fails(b.call('wear_room', ab, 'bg', J({ k: 'img', id: P }), null), 'LINK_NOT_FOUND')
  const m = await card(a, ab, { t: 'backdrop', bg: { k: 'wall', id: 'fake' } }), B = m.meta.card.id; assert.equal(m.meta.card.bg.id, P, '卡片上的背景由伺服器填')
  await fails(a.call('backdrop', B, true), 'LINK_BAD'); await fails(z.call('backdrop', B, true), 'LINK_NOT_FOUND'); await fails(c.call('backdrop', B, null), 'LINK_NOT_FOUND')
  o = await b.call('backdrop', B, true); assert.deepEqual([o.said, o.yes], ['yes', 1]); assert.equal((await worn(b, [], ab)).room.bg.id, P); assert.equal(await one('select count(*)::int v from public.warmth_link_media_uses where media = $1', P) >= 3, true, '照片還有人用，不會被清掉')
  await fails(card(b, ab, { t: 'backdrop' }), 'LINK_FORBIDDEN'); const m2 = await card(a, ab, { t: 'backdrop' }); await a.call('recall', m2.id); await fails(b.call('backdrop', m2.meta.card.id, true), 'LINK_NOT_FOUND')
  ok('背景每個聊天室各自的；一起用要對方答應；收回的邀請不能再答應')

  // ---------- 表情包 ----------
  const K = id(), I = [id(), id(), id()], M = [await photo(a), await photo(a), await photo(a, 900, 'image/gif')]; await a.call('sticker_pack_save', K, '貓', null)
  let s = await a.call('stickers_put', K, J(I.map((x, i) => ({ id: x, m: M[i], name: '貓' + i, w: 200, h: 200 })))); assert.equal(s.mine[0].items.length, 3)
  await fails(a.call('stickers_put', K, J([{ id: id(), m: await photo(a, 400000), w: 9, h: 9 }])), 'LINK_TOO_BIG'); await fails(b.call('stickers_put', K, J([{ id: id(), m: await photo(b), w: 9, h: 9 }])), 'LINK_NOT_FOUND'); await fails(a.call('stickers_put', K, J([{ id: id(), m: await photo(b), w: 9, h: 9 }])), 'LINK_NOT_FOUND')
  await a.call('stickers_set', 'sort', `{${[I[2], I[0], I[1]].join(',')}}`, null); await a.call('stickers_set', 'name', `{${I[0]}}`, '收到'); s = await a.call('stickers'); assert.deepEqual(s.mine[0].items.map((x) => x.name), ['貓2', '收到', '貓1'])
  await fails(b.call('sticker_pack', K, null), 'LINK_NOT_FOUND'); await fails(b.call('sticker_pack', K, true), 'LINK_NOT_FOUND'); await fails(card(a, ab, { t: 'stickers', id: K }), 'LINK_FORBIDDEN')
  const sent = await card(a, ab, { t: 'sticker', id: I[0] }); assert.equal(sent.meta.card.m, M[0]); assert.equal(sent.body, '[表情] 收到'); assert.equal(sent.meta.card.pack, undefined, '沒開放收藏就不帶出處')
  await fails(card(b, ab, { t: 'sticker', m: M[1], name: 'x', w: 1, h: 1 }), 'LINK_NOT_FOUND')
  await a.call('sticker_pack_save', K, '貓', true); await card(a, ab, { t: 'stickers', id: K }); await b.call('sticker_pack', K, true); s = await b.call('stickers'); assert.equal(s.kept.length, 1); await card(b, ab, { t: 'sticker', id: I[1] })
  await fails(b.call('stickers_set', 'drop', `{${I[0]}}`, null), 'LINK_NOT_FOUND'); await a.call('sticker_pack_save', K, '貓', false); assert.equal((await b.call('stickers')).kept.length, 1, '關掉收藏之後，已經收下的人留著'); await fails(c.call('sticker_pack', K, true), 'LINK_NOT_FOUND')
  ok('表情包：排序、命名、300 KB；沒開放不能收也不能轉；別人動不了我的')

  // ---------- 主題工坊 ----------
  const T = id(), data = { frame: { src: 'sweet-9-2' }, bub, bg: { k: 'wall', id: 'rain' }, pix: { hair: 'bob' } }; let t = await a.call('theme_save', T, '雨天', '下雨穿', 'friends', J(data)); assert.equal(t.data.pix, undefined, '像素形象是自己的，不跟著發布')
  assert.equal((await b.call('themes', 'friends', 0)).list[0].id, T); await fails(z.call('theme', T), 'LINK_NOT_FOUND'); assert.equal((await z.call('themes', 'new', 0)).list.length, 0)
  await fails(a.call('theme_save', id(), '照片', '', 'all', J({ ...data, bg: { k: 'img', id: P } })), 'LINK_BAD'); await fails(a.call('theme_save', id(), '節日', '', 'all', J({ ...data, frame: { fest: 'birthday' } })), 'LINK_BAD'); await fails(b.call('theme_save', T, '搶', '', 'all', J(data)), 'LINK_NOT_FOUND')
  await a.call('theme_save', T, '雨天', '下雨穿', 'all', J(data)); await z.call('theme_mark', T, 'like', true); await z.call('theme_mark', T, 'like', true); t = await b.call('theme_mark', T, 'use', true); assert.deepEqual([t.likes, t.uses], [1, 1]); t = await b.call('theme_mark', T, 'use', true); assert.equal(t.uses, 1, '一個人只算一次')
  await db.query("insert into public.warmth_caps(user_id, caps) values ($1, '{\"minor\":true}') on conflict (user_id) do update set caps = excluded.caps", [z.uid]); assert.deepEqual([(await z.call('themes', 'new', 0)).list.length, (await z.call('themes', 'new', 0)).kid], [0, true]); await fails(z.call('theme_save', id(), '我的', '', 'all', J(data)), 'LINK_PROTECTED'); await fails(z.call('theme', T), 'LINK_NOT_FOUND')
  await calm(); for (let i = 0; i < 30; i++) { await a.call('theme_save', id(), '第' + i, '', 'all', J(data)); if (i % 10 === 9) await calm() } const p1 = await b.call('themes', 'new', 0), p2 = await b.call('themes', 'new', 24); assert.deepEqual([p1.list.length, p1.more, p2.more], [24, true, false]); assert.equal(new Set([...p1.list, ...p2.list].map((x) => x.id)).size, 31)
  await db.query('select public.warmth_link__hush_theme($1)', [T]); await fails(b.call('theme', T), 'LINK_NOT_FOUND'); assert.equal((await a.call('theme', T)).hush, true); await a.call('block', b.id); assert.equal((await b.call('themes', 'new', 0)).list.length, 0)
  ok('主題：好友與公開分得開，照片與節日框不能發布，未成年只給好友，喜歡和套用不會灌水，被檢舉的收起來')

  // ---------- 匯出、內部函式、註銷 ----------
  const x = await one('select public.warmth_link__export_outfit($1) v', a.id); assert.ok(J(x).includes('雨天') && J(x).includes('貓')); assert.ok(!J(x).includes(z.id))
  const leak = (await db.query(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'warmth\\_link\\_\\_%' and (p.proname ~ '(wear|worn|fest|theme|sticker|backdrop|pack|outfit)') and has_function_privilege('authenticated', p.oid, 'execute')`)).rows; assert.deepEqual(leak, [])
  const bare = (await db.query(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname ~ '^warmth_link_(wear|backdrops|sticker|theme)' and c.relkind = 'r' and (not c.relrowsecurity or has_table_privilege('authenticated', c.oid, 'select'))`)).rows; assert.deepEqual(bare, [])
  await db.query('delete from public.warmth_link_profiles where id = $1', [a.id]); for (const q of ['wear', 'wear_sets', 'wear_rooms', 'wear_gifts']) assert.equal(await one(`select count(*)::int v from public.warmth_link_${q} where user_id = $1`, a.id), 0); assert.equal(await one('select count(*)::int v from public.warmth_link_themes where owner = $1', a.id), 0); assert.equal((await b.call('stickers')).kept.length, 0)
  await load(); ok('匯出只有自己的；內部函式和資料表直接叫不到；註銷全部刪掉；再跑一次也沒事')
})

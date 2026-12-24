// 個人主頁：模組可見範圍、草稿不外洩、封鎖與找不到、作品、喜歡、留言板、徽章不能自己加、檢舉隱藏、匯出。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270504_warmth_link_home.sql', async ({ db, person, load }) => {
  await db.query("create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')"); await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.includes(code) ? true : assert.fail(`${code} ← ${e.message}`))), J = JSON.stringify, calm = () => db.query('delete from public.warmth_link_rate')
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), z = await person('路人')
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); await y.call('respond', q.id, true) }
  await pal(a, b); await pal(a, c)
  const photo = async (who, mime = 'image/png') => { const x = id(); await db.query('insert into public.warmth_link_media(id, owner, name, mime, size, parts, have) values ($1,$2,$3,$4,1000,1,1)', [x, who.id, 'x', mime]); await db.query("insert into public.warmth_link_media_parts(media, n, data) select $1, 0, 'AAAA' where to_regclass('public.warmth_link_media_parts') is not null", [x]).catch(() => {}); return x }
  const tag = async (who, name, ids) => (await who.call('tag_save', null, name, 0, `{${ids.join(',')}}`)).id
  const home = (who, of = a, as = null, draft = false) => who.call('home', of?.id ?? null, as, draft), kinds = (r) => r.doc.mods.map((m) => m.i).join(' ')
  const M = (i, t, see, d = {}, o = {}) => ({ i, t, w: 'f', see, d, ...o }), save = (who, doc, pub = false, rev = null) => who.call('home_save', J(doc), pub, rev)

  // ---------- 沒設定過 ----------
  let r = await home(b); assert.equal(r.set, false); assert.equal(r.who.nickname, '小安'); assert.ok(Array.isArray(r.doc.mods)); ok('沒設定過也有一頁，不是錯誤')
  assert.equal((await b.call('home_brief', a.id)).set, false); await fails(home(b, { id: id() }), 'LINK_NOT_FOUND')
  {   // 沒佈置過的主頁也要有「收藏」那一格：虛擬收藏裡按了「放到主頁」的那一件，好友看得到，其他的看不到
    const at = Date.now() - 9000, T = (v) => Object.fromEntries(Object.keys(v).map((k) => [k, at])), box = id(), v0 = { title: '虛擬收藏', rate: 'off' }, it = (v) => ({ id: id(), list: box, key: '', kt: at, v, t: { ...T(v), list: at } })
    await b.call('den_push', J([{ id: box, kind: 'vault', v: v0, t: T(v0) }]), J([it({ title: '雨夜痛包', state: 'done', hide: false, 'x.t': 'bag' }), it({ title: '不給看的票根', state: 'done', hide: true, 'x.t': 'ticket' })])); assert.ok(!(await home(a, b)).doc.mods.some((m) => m.t === 'vault'))
    await b.call('den_share', box, 'friends', null, null, null); const m = (await home(a, b)).doc.mods.find((x) => x.t === 'vault'); assert.deepEqual([m.x.n, m.x.l.map((x) => x.v.title)], [1, ['雨夜痛包']])
    assert.ok(!(await home(z, b).catch(() => ({ doc: { mods: [] } }))).doc?.mods.some((m) => m.t === 'vault')); ok('沒佈置過的主頁：放上去的收藏好友看得到，其他的看不到')
  }

  // ---------- 可見範圍 ----------
  const t = await tag(a, '同事', [b.id])
  const doc = { lay: 'zine', cover: { k: 'drift', a: '#112233', b: '#445566' }, acc: '#5F7FB0', mods: [M('all1', 'text', 'all', { x: '公開字' }), M('fri1', 'text', 'friends', { x: '好友字' }), M('tag1', 'text', 'tags', { x: '標籤字' }, { ids: [t] }), M('me11', 'text', 'me', { x: '秘密字' }), M('bad1', 'nope', 'all')] }
  let s = await save(a, doc); assert.equal(s.dirty, true); assert.equal(s.set, false)
  for (const w of [b, c, z]) { const x = await home(w).catch((e) => e.message); assert.ok(!J(x).includes('字'), '草稿沒有給別人') }
  assert.equal((await home(b, a, null, true)).set, false, '別人要草稿也拿不到'); assert.ok(!J(await home(b, a, null, true)).includes('秘密字')); ok('還沒發布：別人看不到草稿')
  s = await save(a, doc, true, s.rev); assert.equal(s.set, true); assert.equal(s.dirty, false)
  assert.equal(kinds(await home(b)), 'all1 fri1 tag1'); assert.equal(kinds(await home(c)), 'all1 fri1'); assert.equal(kinds(await home(z).catch(() => ({ doc: { mods: [] } }))).includes('fri1'), false)
  assert.ok(!J([await home(b), await home(c)]).includes('秘密字')); assert.ok(!J(await home(c)).includes(t), '別人看不到我用了哪個標籤'); assert.ok(!J(await home(b)).includes('"ids"'))
  assert.equal(kinds(await home(a, a)), 'all1 fri1 tag1 me11'); ok('公開、好友、標籤、只有自己：各看各的')
  assert.equal(kinds(await home(a, a, 'other')), 'all1'); assert.equal(kinds(await home(a, a, 'friend')), 'all1 fri1'); assert.equal(kinds(await home(a, a, t)), 'all1 fri1 tag1')
  assert.equal(kinds(await home(b, a, 'other')), 'all1 fri1 tag1', '別人帶「假裝誰」沒有作用'); ok('別人眼中的我和實際看到的一致')
  await a.call('home_save', J({ ...doc, mods: [M('new1', 'text', 'all', { x: '改到一半' })] }), false, null); assert.ok(!J(await home(b)).includes('改到一半')); assert.ok(J(await home(a, a, null, true)).includes('改到一半'))
  assert.deepEqual((await save(a, doc, true, 1)).newer, true); assert.ok(!J(await home(b)).includes('改到一半')); await a.call('home_save', null, false, null); assert.equal(kinds(await home(a, a, null, true)), 'all1 fri1 tag1 me11'); ok('再編輯：發布前別人看到舊的；舊版本不會蓋掉新的；可以放棄草稿')

  // 名片設成「有連結的人」：好友也看得到，自己的主頁、「好友看到的樣子」就要一起看得到（以前自己這邊整塊不見，以為沒有給人看）
  {
    const card = id(), face = async (see) => { await a.call('card_save', card, J({ purpose: 'daily', title: '日常', main: true, see, data: [{ k: 'name', v: '連結卡' }] }), null); return [await home(a), await home(a, a, 'friend'), await home(b), await home(a, a, 'other')].map((r) => (r.doc.mods || []).some((m) => m.t === 'about' && m.x?.name === '連結卡')) }
    await save(a, { ...doc, mods: [...doc.mods, M('card', 'about', 'all', {})] }, true, null); assert.deepEqual(await face('friends'), [true, true, true, false]); assert.deepEqual(await face('link'), [true, true, true, false]); assert.deepEqual(await face('public'), [true, true, true, true]); assert.deepEqual(await face('private'), [false, false, false, false])
    await a.call('card_drop', card); await save(a, doc, true, null); ok('名片放在主頁：自己看到的、好友看到的、預覽的一致')
  }

  // ---------- 對一位好友關掉「允許查看資料」：只剩公開的，別的好友照舊，聊天與關係都在 ----------
  {
    const card = id(), list = id(); await a.call('card_save', card, J({ purpose: 'daily', title: '日常', data: [{ k: 'about', v: '好友才看得到' }] }), null)
    await db.query("insert into public.warmth_link_den_lists(id, owner, kind, v, see, rev) values ($1, $2, 'anime', '{\"title\":\"追番\"}', 'friends', 1)", [list, a.id])
    await a.call('privacy', J({ presence: 'online' })); await a.call('mood', J({ key: 'game' })); await a.call('status', null, null)
    const room = (await b.call('contacts', '{}')).friends.find((f) => f.id === a.id).room || (await b.call('direct', a.id)).room
    const seen = async (w) => { const f = (await w.call('contacts', '{}')).friends.find((x) => x.id === a.id), p = await w.call('peek', a.id), st = w === b ? (await b.call('status', room, null)).presence : p.online; return [kinds(await home(w)).includes('fri1'), !!(await w.call('card_brief', a.id)), (await w.call('den_of', a.id)).lists.length, f.mood?.key || '', f.online || '', p.mood?.key || '', p.online || '', st || ''] }
    const all = [true, true, 1, 'game', 'online', 'game', 'online', 'online'], none = [false, false, 0, '', '', '', '', '']
    assert.deepEqual(await seen(b), all); assert.equal((await a.call('contacts', '{}')).friends.find((f) => f.id === b.id).data, true)
    await a.call('friend_set', b.id, J({ data: false })); assert.equal((await a.call('contacts', '{}')).friends.find((f) => f.id === b.id).data, false)
    assert.deepEqual(await seen(b), none); assert.equal(kinds(await home(b)), 'all1', '公開的照樣看得到'); assert.deepEqual(await seen(c), all, '其他好友不受影響')
    assert.equal((await b.call('contacts', '{}')).friends.some((f) => f.id === a.id), true); assert.ok(!J(await b.call('contacts', '{}')).includes('"data": false') && (await b.call('contacts', '{}')).friends.find((f) => f.id === a.id).data === true, '對方不會知道自己被關掉')
    await a.call('friend_set', b.id, J({ data: true })); assert.deepEqual(await seen(b), all); await a.call('privacy', J({ presence: 'hidden' })); await calm(); ok('對一位好友關掉「允許查看資料」：個人空間、名片、坑單、狀態、在線都收起來，打開就回來')
  }

  // ---------- 整頁關起來、封鎖 ----------
  await a.call('home_see', 'me'); r = await home(b); assert.ok(r.shut); assert.ok(!J(r).includes('公開字')); assert.equal((await b.call('home_brief', a.id)).set, false); await a.call('home_see', 'all'); await fails(a.call('home_see', 'x'), 'LINK_BAD')
  assert.equal((await b.call('home_brief', a.id)).cover.a, '#112233'); await a.call('home_cover', J({ k: 'drift', a: '#000000', b: '#FFFFFF' })); assert.equal((await home(b)).doc.cover.a, '#000000'); ok('整頁只給自己；換封面馬上和朋友圈同步')

  // ---------- 怪值 ----------
  const mine = await photo(a), other = await photo(b)
  await fails(save(a, { ...doc, css: [{ s: 'evil', p: { position: 'fixed' } }] }, true), 'LINK_BAD')
  await fails(save(a, { ...doc, mods: Array.from({ length: 25 }, (_, i) => M('n' + i, 'text', 'all', { x: '多' })) }, true), 'LINK_LIMIT')
  await save(a, { ...doc, junk: 'x', mods: [M('ph1', 'photo', 'all', { img: other, x: '<b>x</b>' }), M('ph2', 'photo', 'all', { img: mine })] }, true)
  r = await home(b); assert.equal(r.doc.junk, undefined); assert.equal(+(await one("select count(*) v from public.warmth_link_media_uses where media = $1 and ref like 'home:%'", other)), 0, '填別人的圖不會讓它變成看得到'); assert.equal(+(await one("select count(*) v from public.warmth_link_media_uses where media = $1 and ref like 'home:%'", mine)), 1); ok('沒列出的欄位丟掉、別人的圖不會因此公開、太多模組與危險樣式擋掉')
  await calm()

  // ---------- 作品 ----------
  const w1 = id(), w2 = id(), W = (o) => J({ kind: 'art', title: '退潮', own: 'orig', see: 'all', media: [mine, other], tags: ['海'], ...o })
  let w = await a.call('work_save', w1, W({ link: 'https://example.com/a' })); assert.equal(w.media.length, 1); await a.call('work_save', w2, W({ title: '只有我', see: 'me' }))
  await fails(a.call('work_save', id(), W({ link: 'javascript:alert(1)' })), 'LINK_BAD'); await fails(a.call('work_save', id(), W({ title: ' ' })), 'LINK_BAD'); await fails(b.call('work_save', w1, W({})), 'LINK_NOT_FOUND')
  assert.equal((await b.call('works', a.id, 0)).n, 1); assert.equal((await a.call('works', null, 0)).n, 2); assert.equal((await b.call('work', w2)).gone, true); assert.equal((await b.call('work', w1)).title, '退潮')
  assert.deepEqual(await b.call('work_like', w1, true), { liked: true, likes: 1 }); assert.equal((await b.call('work_like', w1, true)).likes, 1); await fails(a.call('work_like', w1, true), 'LINK_BAD'); await fails(b.call('work_like', w2, true), 'LINK_NOT_FOUND')
  assert.equal((await b.call('work_drop', w1)).gone, 0); ok('作品：私人的看不到、只能改自己的、喜歡只算一次、連結只收 https')

  // ---------- 留言板 ----------
  await fails(b.call('wall_say', a.id, '嗨'), 'LINK_'); await save(a, { ...doc, mods: [M('bo1', 'board', 'all', { who: 'friends' })] }, true)
  const n = await b.call('wall_say', a.id, '路過'); assert.equal((await c.call('wall', a.id, null)).l.length, 1); await fails(z.call('wall_say', a.id, '嗨'), 'LINK_')
  await c.call('wall_drop', n.id); assert.equal((await b.call('wall', a.id, null)).l.length, 1, '別人刪不掉'); await fails(c.call('wall_back', n.id, '冒充'), 'LINK_'); await a.call('wall_back', n.id, '歡迎'); assert.equal((await b.call('wall', a.id, null)).l[0].back, '歡迎'); await a.call('wall_drop', n.id); assert.equal((await b.call('wall', a.id, null)).l.length, 0); ok('留言板：好友才能留、只有主人能回、主人和本人能刪')

  // ---------- 徽章 ----------
  const got = (await a.call('badges')).l ?? (await a.call('badges')); const ids = (Array.isArray(got) ? got : got.list).map((x) => x.id); assert.ok(ids.includes('home-first') || ids.length > 0)
  assert.equal(await one('select public.warmth_link__badge_has($1,$2) v', a.id, 'not-real'), false)
  await save(a, { ...doc, mods: [M('bd1', 'badges', 'all', { l: ['old-friend', 'made-up', ...ids.slice(0, 1)] })] }, true); const shown = J((await home(b)).doc.mods); assert.ok(!shown.includes('made-up')); assert.ok(shown.includes(ids[0]))
  await db.query('begin'); await db.query('set local role authenticated').catch(() => {}); await assert.rejects(db.query("insert into public.warmth_link_badges(owner, id) values ($1, 'made-up')", [a.id])); await db.query('rollback'); ok('徽章：沒得到的填進去也不會出現，資料表不能直接寫')

  // ---------- 未成年：公開也只給好友 ----------
  const y = await person('小滿'); await calm(); await pal(b, y); await db.query("insert into public.warmth_caps(user_id, caps) select user_id, '{\"minor\":true}' from public.warmth_link_profiles where id = $1", [y.id])
  await save(y, { ...doc, mods: [M('all1', 'text', 'all', { x: '公開字' })] }, true); const yw = id(); await y.call('work_save', yw, J({ kind: 'art', title: '未成年的作品', own: 'orig', see: 'all' }))
  assert.equal(kinds(await home(b, y)), 'all1'); assert.ok(!J(await home(z, y).catch(() => ({}))).includes('公開字')); assert.equal((await z.call('work', yw)).gone, true); assert.ok(!J(await home(y, y, 'other')).includes('公開字')); ok('未成年選公開，實際只有好友看得到')

  // ---------- 檢舉：三個不同的人之後先藏起來 ----------
  await calm(); await a.call('home_see', 'all'); const many = [b, c, await person('丁'), await person('戊')]; for (const p of many.slice(2)) await pal(p, a); await calm()
  const send = (p, kind, ref) => p.call('report_send', a.id, kind, ref, '侵權', '', null, false); await fails(send(b, 'work', w2), 'LINK_'); await fails(send(b, 'home', id()), 'LINK_')
  for (const p of many.slice(0, 3)) await send(p, 'work', w1); assert.equal((await b.call('work', w1)).gone, true); assert.equal((await a.call('work', w1)).held, true, '本人看得到，也知道被藏起來')
  for (const p of many.slice(0, 3)) await send(p, 'home', a.id); r = await home(many[3]); assert.ok(!J(r).includes('公開字')); ok('檢舉：看不到的不能檢舉；三個人檢舉後對別人先隱藏，本人仍看得到')

  // ---------- 匯出、封鎖、註銷 ----------
  const ex = await one('select public.warmth_link__export_home($1) v', a.id); assert.ok(J(ex).includes('退潮') && J(ex).includes('只有我'))
  await a.call('block', b.id); await fails(home(b), 'LINK_NOT_FOUND'); await fails(b.call('works', a.id, 0), 'LINK_NOT_FOUND'); assert.equal((await b.call('work', w1)).gone, true); assert.equal(await b.call('home_brief', a.id), null); assert.equal(await home(b).catch((e) => e.message.replace(/a.id/g, '')), await home(b, { id: id() }).catch((e) => e.message)); ok('封鎖後什麼都看不到，說法和沒有這個人一樣')
  await db.query('delete from public.warmth_link_profiles where id = $1', [a.id]).catch(() => {})
  assert.equal(+(await one("select count(*) v from information_schema.role_table_grants where table_name in ('warmth_link_homes','warmth_link_works','warmth_link_work_likes','warmth_link_home_notes','warmth_link_badges') and grantee in ('anon','authenticated','PUBLIC')")), 0); ok('五張表都沒有開給前端')
})

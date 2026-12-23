// 朋友圈（真人好友）：誰看得到、留言與讚的可見範圍、限時動態、通知、檢舉、匯出。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270408_warmth_link_moments.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const meet = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  // 成為好友，而且互相打開「允許查看動態」（預設是關的）
  const pal = async (x, y) => { const room = await meet(x, y); await x.call('moment_allow', [y.id]); await y.call('moment_allow', [x.id]); return room }
  const J = JSON.stringify, rest = () => db.query('delete from public.warmth_link_rate')   // 測試發得比人快，每一段開始前把次數清掉
  const post = (p, x) => p.call('moment_post', J({ type: 'text', text: '今天的雲', ...x }))
  const feed = async (p, ...a) => (await p.call('moments', ...a)).list
  const ids = async (p, ...a) => (await feed(p, ...a)).map((x) => x.id)
  const sees = async (p, m) => { try { return (await p.call('moment', m)).id === m } catch (e) { assert.ok(e.message.startsWith('LINK_NOT_FOUND'), e.message); return false } }
  const img = 'data:image/png;base64,' + Buffer.from('photo').toString('base64')
  const file = async (p, data = img) => { const m = id(); await p.call('media_put', m, data, '{"w":1200,"h":900}'); return m }

  // 小安是作者；藍瀨、Akira 是他的好友，路人不是；藍瀨和 Akira 一開始互相不認識
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), z = await person('路人')
  await meet(a, b); await meet(a, c)
  const tag = (await a.call('tag', J({ name: '同學', members: [b.id] })).catch(() => null))?.id
    ?? await one(`insert into public.warmth_link_tags(pid, name) values ($1, '同學') returning id v`, a.id)
  if (!(await one('select count(*)::int v from public.warmth_link_tag_members where tag = $1', tag))) await db.query('insert into public.warmth_link_tag_members(tag, pid, friend) values ($1,$2,$3)', [tag, a.id, b.id])

  // ---------- 可見範圍 ----------
  const every = { public: { see: 'public' }, friends: { see: 'friends' }, tags: { see: 'tags', see_ids: [tag] }, picked: { see: 'picked', see_ids: [c.id] }, except: { see: 'except', see_ids: [b.id] }, exceptTag: { see: 'except', see_ids: [tag] }, private: { see: 'private' } }
  const at = {}; for (const [k, v] of Object.entries(every)) at[k] = (await post(a, { text: k, ...v })).id
  const matrix = async (p) => { const o = {}; for (const k in at) o[k] = await sees(p, at[k]); return o }
  assert.deepEqual(await matrix(a), { public: true, friends: true, tags: true, picked: true, except: true, exceptTag: true, private: true }, '作者自己都看得到')
  // 剛成為好友：預設沒有打開「允許查看動態」，只看得到公開的；指定給他也一樣，要先打開
  const closed = { public: true, friends: false, tags: false, picked: false, except: false, exceptTag: false, private: false }
  assert.deepEqual(await matrix(b), closed); assert.deepEqual(await matrix(c), closed); assert.deepEqual(await ids(b), [at.public])
  assert.equal((await a.call('moment_allow', [b.id, c.id, z.id])).n, 2, '只對好友有效'); assert.equal((await a.call('moment_allow', [], [c.id])).n, 1); assert.deepEqual(await matrix(c), closed); await a.call('moment_allow', [c.id])
  assert.deepEqual(await matrix(b), { public: true, friends: true, tags: true, picked: false, except: false, exceptTag: false, private: false })
  assert.deepEqual(await matrix(c), { public: true, friends: true, tags: false, picked: true, except: true, exceptTag: true, private: false })
  assert.deepEqual(await ids(b), [at.tags, at.friends, at.public], '時間線和單則的規則一樣')
  assert.deepEqual(await ids(c), [at.exceptTag, at.except, at.picked, at.friends, at.public])
  assert.deepEqual(await ids(z), [])
  assert.deepEqual(await matrix(z), { public: false, friends: false, tags: false, picked: false, except: false, exceptTag: false, private: false }, '沒找到過這個人：連公開的也不能照編號一則一則翻')
  await fails(z.call('moments', null, a.id), 'LINK_NOT_FOUND')
  await z.call('lookup', 'code', a.code)
  assert.deepEqual(await ids(z, null, a.id), [at.public], '從名片進到主頁：只有公開的')
  assert.deepEqual(await ids(z), [], '陌生人的公開動態不會自己跑進時間線')
  const other = await feed(b); assert.ok(other.every((x) => !('see' in x) && !('see_ids' in x) && !('men' in x)), '別人看不到我設了誰')
  ok('公開、好友、標籤、指定、不給誰看、私人：伺服器一則一則判斷，陌生人只能從主頁看到公開的')

  // 移出標籤之後馬上看不到；標籤改名不影響
  await db.query('delete from public.warmth_link_tag_members where tag = $1', [tag]); assert.equal(await sees(b, at.tags), false); assert.equal(await sees(b, at.exceptTag), true)
  await db.query('insert into public.warmth_link_tag_members(tag, pid, friend) values ($1,$2,$3)', [tag, a.id, b.id])
  // 關掉「允許查看動態」：只剩公開的，他的主頁也不會說「被關掉了」
  await a.call('friend_set', b.id, J({ see_me: false }))
  assert.deepEqual(await matrix(b), closed); const page = await b.call('moments', null, a.id); assert.deepEqual([page.list.map((x) => x.id), page.n], [[at.public], 1]); assert.ok(!JSON.stringify(page).includes('see_me'))
  await a.call('friend_set', b.id, J({ see_me: true }))
  // 我不看他的（自己的 see_them）：時間線沒有，點進主頁還是有
  await b.call('friend_set', a.id, J({ see_them: false })); assert.deepEqual(await ids(b), []); assert.equal(await sees(b, at.friends), true); assert.equal((await ids(b, null, a.id)).length, 3)
  await b.call('friend_set', a.id, J({ see_them: true, hidden: true })); assert.deepEqual(await ids(b), [], '隱藏的好友不出現在時間線')
  await b.call('friend_set', a.id, J({ hidden: false })); assert.equal((await ids(b)).length, 3)
  await b.call('moment_hide', at.friends); assert.deepEqual(await ids(b), [at.tags, at.public]); await b.call('moment_hide', at.friends, false); assert.equal((await ids(b)).length, 3)
  ok('不讓他看、我不看他的、隱藏好友、只隱藏這一則：各管各的')

  // 改範圍：馬上生效
  await a.call('moment_edit', at.friends, J({ see: 'private' })); assert.equal(await sees(b, at.friends), false)
  const back = await a.call('moment_edit', at.friends, J({ see: 'friends' })); assert.equal(back.edited, null, '只改範圍不算編輯過'); assert.equal(await sees(b, at.friends), true)
  await fails(b.call('moment_edit', at.friends, J({ see: 'private' })), 'LINK_NOT_FOUND'); await fails(b.call('moment_drop', at.friends), 'LINK_NOT_FOUND')
  await fails(post(a, { see: 'picked', see_ids: [z.id] }), 'LINK_BAD'); await fails(post(a, { see: 'tags', see_ids: [id()] }), 'LINK_BAD'); await fails(post(a, { see: 'everyone' }), 'LINK_BAD')
  // 解除好友、封鎖
  await z.call('request', a.code, ''); await a.call('block', z.id); await fails(z.call('moments', null, a.id), 'LINK_NOT_FOUND'); assert.equal(await sees(z, at.public), false, '封鎖之後公開的也看不到'); await a.call('unblock', z.id)
  const d = await person('小白'); await pal(a, d); assert.equal(await sees(d, at.friends), true); await a.call('unfriend', d.id); assert.equal(await sees(d, at.friends), false); await d.call('lookup', 'code', a.code); assert.equal(await sees(d, at.public), true)
  await d.call('block', a.id).catch(() => db.query('insert into public.warmth_link_blocks(user_id, blocked_id) values ($1,$2)', [d.id, a.id])); assert.equal(await sees(d, at.public), false, '哪一邊封鎖都一樣')
  ok('改範圍、解除好友、封鎖都馬上生效，別人改不了也刪不掉')

  // ---------- 讚與留言：只看得到共同好友的 ----------
  await b.call('moment_like', at.friends); await c.call('moment_like', at.friends)
  const cb = await b.call('moment_say', at.friends, '這朵像鯨魚'), cc = await c.call('moment_say', at.friends, '我也看到了'), ra = await a.call('moment_say', at.friends, '哈哈對', cb.id)
  const shown = async (p) => { const m = await p.call('moment', at.friends); return [m.likes.length, m.comments.map((x) => x.text)] }
  assert.deepEqual(await shown(a), [2, ['這朵像鯨魚', '我也看到了', '哈哈對']])
  assert.deepEqual(await shown(b), [1, ['這朵像鯨魚', '哈哈對']], '不認識 Akira：看不到他的讚和留言')
  assert.deepEqual(await shown(c), [1, ['我也看到了']], '回覆藍瀨的那一句，也不給不認識藍瀨的人看')
  await fails(c.call('moment_say', at.friends, '你是誰', cb.id), 'LINK_NOT_FOUND')
  await pal(b, c); assert.deepEqual(await shown(c), [2, ['這朵像鯨魚', '我也看到了', '哈哈對']], '變成好友之後就都看得到')
  const w = await person('沒見過'); await fails(w.call('moment_like', at.public), 'LINK_NOT_FOUND'); await z.call('lookup', 'code', a.code)
  await fails(z.call('moment_like', at.public), 'LINK_NOT_FRIEND'); await fails(z.call('moment_say', at.public, '嗨'), 'LINK_NOT_FRIEND')
  await b.call('moment_like', at.friends); assert.equal((await b.call('moment_like', at.friends)).likes.length, 2, '重複按不會變兩個')
  const key = id(), r1 = await b.call('moment_say', at.friends, '重送', null, key), r2 = await b.call('moment_say', at.friends, '重送', null, key); assert.equal(r1.id, r2.id)
  await fails(c.call('moment_unsay', cb.id), 'LINK_NOT_FOUND'); await b.call('moment_unsay', r1.id); await a.call('moment_unsay', cc.id); assert.deepEqual((await shown(a))[1], ['這朵像鯨魚', '哈哈對'])
  await fails(b.call('moment_say', at.friends, '   '), 'LINK_BAD'); await fails(b.call('moment_say', at.friends, 'x'.repeat(501)), 'LINK_TOO_BIG')
  ok('讚與留言只看得到共同好友的；陌生人不能留言；自己的留言自己刪，作者能刪自己動態底下的')

  // ---------- 通知與未讀 ----------
  let n = await a.call('moment_notes'); assert.deepEqual(n.list.map((x) => [x.kind, x.by === b.id ? 'b' : 'c']), [['comment', 'b'], ['like', 'c'], ['like', 'b']]); assert.ok(n.list.every((x) => x.new)); assert.equal(n.people[b.id].nickname, '藍瀨')
  assert.equal((await b.call('moment_notes')).list[0].kind, 'reply')
  let badge = await a.call('moment_badge'); assert.equal(badge.notes, 3); assert.equal(badge.feed, null)
  await a.call('moment_read', null, n.list[0].id); assert.equal((await a.call('moment_badge')).notes, 0)
  await a.call('moment_read', null, 1); assert.equal((await a.call('moment_badge')).notes, 0, '另一台裝置的舊紀錄不會把已讀蓋回去')
  badge = await b.call('moment_badge'); assert.equal(badge.feed.by, a.id); await b.call('moment_read', badge.feed.id); assert.equal((await b.call('moment_badge')).feed, null)
  await c.call('moment_like', at.friends, false); assert.equal((await a.call('moment_notes')).list.filter((x) => x.kind === 'like').length, 1, '收回讚，通知也收回')
  await a.call('unfriend', c.id); assert.ok((await a.call('moment_notes')).list.every((x) => x.by !== c.id)); await pal(a, c)
  const called = await post(a, { text: '下週見', men: [b.id, z.id], see: 'friends' }); assert.deepEqual(called.men, [b.id], '只能提醒好友'); assert.equal((await b.call('moment', called.id)).called, true); assert.equal((await c.call('moment', called.id)).called, undefined)
  assert.equal((await b.call('moment_notes')).list[0].kind, 'mention')
  const quiet = await post(a, { text: '只給 Akira', see: 'picked', see_ids: [c.id], men: [b.id] }); assert.ok((await b.call('moment_notes')).list.every((x) => x.moment !== quiet.id), '看不到的人不會收到提醒')
  ok('讚、留言、回覆、提醒誰看都有通知；已讀只往前；看不到的動態不會漏出通知')

  // ---------- 各種動態 ----------
  await rest()
  const p1 = await file(a), p2 = await file(a), snd = await file(a, 'data:audio/webm;base64,' + Buffer.from('sound').toString('base64')), vid = await file(a, 'data:video/mp4;base64,' + Buffer.from('movie').toString('base64')), his = await file(b)
  const photo = await post(a, { type: 'image', text: '', media: [p2, p1], data: { caps: ['海', ''], evil: '<b>' } }); assert.deepEqual(photo.media.map((x) => [x.id, x.w]), [[p2, 1200], [p1, 1200]], '照放的順序'); assert.deepEqual(photo.data, { caps: ['海', ''] }, '沒寫在規則裡的欄位不存')
  await fails(post(a, { type: 'image', media: [] }), 'LINK_BAD'); await fails(post(a, { type: 'image', media: [his] }), 'LINK_GONE'); await fails(post(a, { type: 'image', media: [snd] }), 'LINK_BAD'); await fails(post(a, { type: 'text', text: ' ' }), 'LINK_BAD'); await fails(post(a, { type: 'nosuch' }), 'LINK_BAD')
  const s1a = await file(a), s2a = await file(a), two = await post(a, { type: 'image', text: '', media: [p1, p2], data: { th: [s1a, s2a], tint: ['#AABBCC', 'red'] } })
  assert.deepEqual([two.data.th, two.data.tint], [[s1a, s2a], ['#aabbcc', null]]); assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'moment:' + two.id), 4, '小圖也要記下來，不然兩天後會被清掉')
  await fails(post(a, { type: 'image', text: '', media: [p1, p2], data: { th: [s1a, his] } }), 'LINK_GONE'); assert.equal((await post(a, { type: 'image', text: '', media: [p1, p2], data: { th: [s1a] } })).data.th, undefined, '對不上就不用')
  assert.equal((await post(a, { type: 'video', media: [vid, p1], data: { secs: 12 } })).data.secs, 12); await fails(post(a, { type: 'video', media: [vid], data: { secs: 90 } }), 'LINK_TOO_BIG')
  const voice = await post(a, { type: 'voice', media: [snd], data: { secs: 8, wave: [1, 200, 30.6, 'x'], time: '05:12', title: '巷口的雨' } }); assert.deepEqual(voice.data, { secs: 8, time: '05:12', wave: [1, 100, 31], title: '巷口的雨' }); await fails(post(a, { type: 'voice', media: [snd], data: { secs: 99 } }), 'LINK_TOO_BIG')
  assert.equal((await post(a, { type: 'music', data: { title: '夜行', artist: '霧港', url: 'https://music.example/x', from: 'app' } })).data.from, 'app'); await fails(post(a, { type: 'music', data: { title: '夜行', url: 'javascript:alert(1)' } }), 'LINK_BAD'); await fails(post(a, { type: 'music', data: { title: '夜行', url: 'http://a.b/c' } }), 'LINK_BAD')
  assert.deepEqual((await post(a, { type: 'mood', text: '想把窗戶打開', data: { word: '鬆了一口氣', a: '#AABBCC', b: '#ddeeff', cut: 3 } })).data, { word: '鬆了一口氣', a: '#aabbcc', b: '#ddeeff', cut: 3 }); await fails(post(a, { type: 'mood', data: { word: '好', a: 'red', b: '#fff' } }), 'LINK_BAD')
  await rest(); const game = await post(a, { type: 'game', data: { game: '兔兔跳跳', score: '1280', unit: '分', from: 'app', best: true, board: [{ n: '藍瀨', s: '1100' }, { n: '小安', s: '1280', me: true }] } }); assert.equal(game.data.board[1].me, true)
  assert.equal((await a.call('moment_edit', game.id, J({ text: '手感正好', data: { game: '兔兔跳跳', score: '99999' } }))).data.score, '1280', '成績不能改'); assert.equal((await post(a, { type: 'game', data: { game: '圍棋', score: '五段' } })).data.from, 'self')
  await fails(post(a, { type: 'oc', media: [p1], data: { name: '霜' } }), 'LINK_BAD'); assert.deepEqual((await post(a, { type: 'oc', media: [p1], data: { name: '霜', own: true, lines: [['身分', '守燈人'], ['討厭', ''], 'x'] } })).data.lines, [['身分', '守燈人']])
  await post(a, { type: 'progress', text: '線稿好了', data: { project: '畢業製作', done: 3, total: 12 } }); const go2 = await post(a, { type: 'progress', text: '上色', data: { project: '畢業製作', done: 5, total: 12, unit: '頁' } }); assert.deepEqual([go2.data.was, go2.data.nth], [3, 2]); await fails(post(a, { type: 'progress', data: { project: 'x', done: 5, total: 3 } }), 'LINK_BAD')
  assert.deepEqual([(await a.call('moment_edit', go2.id, J({ text: '上完色了' }))).data.was, (await a.call('moment', go2.id)).text], [3, '上完色了'])
  const body = `# 開頭\n\n第一段 **很重要** 的話。\n\n![海邊](media:${p1})\n\n- 第一點\n- [連結](https://example.com)\n`
  const art = await post(a, { type: 'article', text: body, data: { title: '我怎麼畫海', cover: p2 } }); assert.equal(art.text, body.trim()); assert.equal(art.data.lead, '開頭 第一段 很重要 的話。 第一點 連結'); assert.deepEqual(new Set(art.media.map((x) => x.id)), new Set([p1, p2]))
  const inFeed = (await feed(b)).find((x) => x.id === art.id); assert.equal(inFeed.text, '', '時間線不送全文'); assert.deepEqual(inFeed.media.map((x) => x.id), [p2]); assert.equal((await b.call('moment', art.id)).text, body.trim())
  await post(b, { type: 'article', text: '字'.repeat(60000), data: { title: '六萬字' } }); await fails(post(b, { type: 'article', text: '字'.repeat(60001), data: { title: '太長' } }), 'LINK_TOO_BIG'); await fails(post(b, { type: 'article', text: '沒標題', data: {} }), 'LINK_BAD'); await fails(post(b, { text: '長'.repeat(3001) }), 'LINK_TOO_BIG')
  assert.equal((await post(b, { text: '在這裡', data: { place: '  舊港\n倉庫 ' } })).data.place, '舊港 倉庫')
  const kk = id(), k1 = await post(b, { text: '斷線重送', key: kk }), k2 = await post(b, { text: '斷線重送', key: kk }); assert.equal(k1.id, k2.id)
  assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'moment:' + photo.id), 2)
  ok('普通、照片、影片、語音、音樂、心情、遊戲、OC、進度、文章：每一種各自檢查，多的欄位不收、成績改不了、全文只在打開時送')

  // ---------- 限時動態 ----------
  await rest()
  const s1 = await post(a, { type: 'image', text: '', media: [p1], story: true }), s2 = await post(a, { text: '晚安', story: true, data: { a: '#223344', b: '#556677' }, see: 'picked', see_ids: [c.id] })
  await fails(post(a, { type: 'image', media: [p1, p2], story: true }), 'LINK_BAD'); await fails(post(a, { text: '公開', story: true, see: 'public' }), 'LINK_BAD'); await fails(a.call('moment_edit', s1.id, J({ text: '改' })), 'LINK_BAD')
  assert.ok(!(await ids(b)).includes(s1.id), '限時動態不在時間線')
  const st = async (p) => (await p.call('moment_stories')).list.map((x) => [x.id, x.seen]); assert.deepEqual(await st(b), [[s1.id, false]]); assert.deepEqual(await st(c), [[s1.id, false], [s2.id, false]]); assert.deepEqual(await st(z), [])
  assert.equal((await b.call('moment_badge')).stories, true); await b.call('moment_seen', [s1.id, s2.id]); assert.deepEqual(await st(b), [[s1.id, true]]); assert.equal((await b.call('moment_badge')).stories, false)
  const seen = await a.call('moment_views', s1.id); assert.deepEqual(seen.list.map((x) => x.by), [b.id]); await fails(b.call('moment_views', s1.id), 'LINK_NOT_FOUND'); assert.equal((await a.call('moment_views', s2.id)).list.length, 0, '看不到的人不會被記成看過')
  assert.equal((await a.call('moment', s1.id)).views, 1); assert.equal((await b.call('moment', s1.id)).views, undefined); await fails(b.call('moment_keep', s1.id), 'LINK_BAD')
  await db.query(`update public.warmth_link_moments set at = at - interval '25 hours', until = until - interval '25 hours' where id = $1`, [s1.id])
  assert.equal(await sees(b, s1.id), false, '時間到了別人就拿不到'); assert.deepEqual(await st(b), []); assert.deepEqual((await a.call('moment_old')).list.map((x) => x.id), [s1.id]); assert.equal(await sees(a, s1.id), true); assert.deepEqual((await b.call('moment_old')).list, [])
  ok('限時動態：二十四小時一到就不送出，本人在「過期的動態」還看得到；看過的名單只有作者拿得到')

  // ---------- 收藏、刪除、復原 ----------
  await b.call('moment_keep', photo.id); assert.deepEqual((await b.call('moment_kept')).list.map((x) => x.id), [photo.id])
  await a.call('moment_drop', photo.id); assert.equal(await sees(b, photo.id), false); assert.equal(await sees(a, photo.id), false); const kept = await b.call('moment_kept'); assert.deepEqual([kept.list[0].lost, kept.list[0].text], [true, undefined], '作者刪掉之後收藏裡不留內容')
  await a.call('moment_drop', photo.id, true); assert.equal(await sees(b, photo.id), true); await a.call('moment_drop', photo.id)
  await db.query(`update public.warmth_link_moments set gone_at = now() - interval '2 days' where gone`); await one('select public.warmth_link__moment_sweep() v'); assert.equal(await one('select count(*)::int v from public.warmth_link_moments where id = $1', photo.id), 0); assert.equal(await one(`select count(*)::int v from public.warmth_link_media_uses where ref = $1`, 'moment:' + photo.id), 0); assert.deepEqual((await b.call('moment_kept')).list, [])
  assert.deepEqual((await a.call('moment_old')).list.map((x) => x.id), [s1.id], '清理不會刪掉過期的限時動態')
  ok('刪掉馬上看不到、一天內可以復原，之後連檔案的使用紀錄一起清掉')

  // ---------- 檢舉 ----------
  await rest()
  const bad = (await post(a, { text: '奇怪的內容', see: 'friends' })).id, e = await person('小E'), f = await person('小F'); await pal(a, e); await pal(a, f)
  await fails(z.call('moment_report', bad, '騷擾'), 'LINK_NOT_FOUND'); await fails(a.call('moment_report', bad, '騷擾'), 'LINK_BAD'); await fails(b.call('moment_report', bad, '不喜歡'), 'LINK_BAD')
  await b.call('moment_report', bad, '騷擾'); await b.call('moment_report', bad, '其他', '補充'); assert.equal(await sees(c, bad), true, '同一個人檢舉兩次只算一次'); assert.ok(!(await ids(b)).includes(bad), '檢舉的人不用再看到')
  await e.call('moment_report', bad, '不當內容'); assert.equal(await sees(c, bad), true); await f.call('moment_report', bad, '騷擾'); assert.equal(await sees(c, bad), false); assert.equal((await a.call('moment', bad)).held, true, '作者看得到自己的，知道正在處理')
  await one('select public.warmth_link__moment_judge($1, true) v', bad); assert.equal(await sees(c, bad), true); await c.call('moment_report', bad, '騷擾'); assert.equal(await sees(c, bad), true, '看過之後要再有三個人檢舉才會再收起來')
  await one('select public.warmth_link__moment_judge($1, false) v', bad); assert.equal(await sees(a, bad), false)
  const say = await b.call('moment_say', at.friends, '難聽的話'); for (const p of [a, c]) await p.call('moment_report', at.friends, '騷擾', '', say.id); await pal(b, e); assert.ok((await shown(a))[1].includes('難聽的話')); await e.call('moment_report', at.friends, '騷擾', '', say.id); assert.ok(!(await shown(a))[1].includes('難聽的話')); assert.ok((await shown(b))[1].includes('難聽的話'))
  ok('三個不同的人檢舉就先收起來，只剩作者看得到；處理過才重新算；留言也一樣')

  // ---------- 傳到聊天 ----------
  await rest()
  const room = (await a.call('rooms')).rooms.find((x) => x.kind === 'direct' && JSON.stringify(x).includes(b.id)).id, g = (await b.call('group_create', '群', [c.id, a.id])).id ?? (await b.call('rooms')).rooms.find((x) => x.kind === 'group').id
  await a.call('send', room, 'card', '', J({ card: { t: 'moment', id: String(at.friends), line: '假的' } }), id())
  const card = (await db.query(`select body, meta -> 'card' as c from public.warmth_link_messages where kind = 'card' order by id desc limit 1`)).rows[0]; assert.equal(card.body, '[動態] friends'); assert.deepEqual([card.c.name, card.c.line], ['小安', 'friends'], '卡片的字由伺服器自己查')
  await fails(b.call('send', g, 'card', '', J({ card: { t: 'moment', id: at.friends } }), id()), 'LINK_FORBIDDEN'); await fails(b.call('send', g, 'card', '', J({ card: { t: 'moment', id: at.picked } }), id()), 'LINK_NOT_FOUND')
  const y = await person('小Y'); await pal(b, y); const g2 = (await b.call('group_create', '群二', [y.id, c.id])).id ?? (await b.call('rooms')).rooms.find((x) => x.name === '群二').id
  assert.equal(await sees(y, at.public), false); await b.call('send', g2, 'card', '', J({ card: { t: 'moment', id: at.public } }), id()); const msg = await one(`select max(id) v from public.warmth_link_messages where room_id = $1 and kind = 'card'`, g2)
  await fails(z.call('moment', at.friends, msg), 'LINK_NOT_FOUND'); assert.equal((await y.call('lookup', 'member', a.id)).found, false); assert.equal((await y.call('moment', at.public, msg)).pal, false, '公開的動態可以從聊天裡的卡片打開')
  const face = await y.call('lookup', 'member', a.id); assert.deepEqual([face.found, face.by, face.person.state], [true, 'moment', 'none'], '看過公開動態的人，點作者打得開名片、加得了好友')
  ok('自己的動態可以傳到聊天，別人的只有公開的能傳；沒開放的人點卡片也看不到')

  // ---------- 受保護帳號、限次、匯出、註銷 ----------
  await rest()
  await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)'); const kid = await person('小朋友'); await pal(kid, a); const open = (await post(kid, { text: '公開過的', see: 'public' })).id
  await db.query(`insert into public.warmth_caps values ($1, '{"minor":true}')`, [kid.uid]); await z.call('lookup', 'code', kid.code).catch(() => {}); await db.query('insert into public.warmth_link_looks(viewer, pid, via) values ($1,$2,$3) on conflict do nothing', [z.id, kid.id, 'code'])
  await fails(post(kid, { see: 'public' }), 'LINK_PROTECTED'); assert.equal(await sees(z, open), false, '變成受保護帳號之後，以前公開的也只剩好友看得到'); assert.equal(await sees(a, open), true)
  const h = await person('手很快'); let sent = 0; await fails((async () => { for (; sent < 40; sent++) await post(h, {}) })(), 'LINK_RATE'); assert.equal(sent, 20)
  const out = await one('select public.warmth_link__export_moments($1) v', b.id); assert.ok(out.posts.length >= 3 && out.comments.length >= 2 && out.views.length === 1); assert.ok(!JSON.stringify(out).includes('我怎麼畫海'), '匯出只有自己的東西')
  const direct = await session(b); await assert.rejects(direct.c.query('select * from public.warmth_link_moments'), /permission denied/); await assert.rejects(direct.c.query('select public.warmth_link__export_moments($1)', [a.id]), /permission denied/)
  await db.query('delete from auth.users where id = $1', [b.uid]); assert.equal(await one('select count(*)::int v from public.warmth_link_moments where owner = $1', b.id), 0); assert.ok((await shown(a))[1].every((x) => x !== '這朵像鯨魚'))
  ok('受保護帳號不能公開；發太快會擋；匯出只有自己的；註銷之後動態、留言、讚都清掉')

  const wide = (await db.query(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and (p.proname like 'warmth\\_link\\_\\_m%' or p.proname in ('warmth_link__card_moment','warmth_link__export_moments')) and (has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute'))`)).rows
  assert.deepEqual(wide, []); assert.deepEqual((await db.query(`select tablename from pg_tables where schemaname='public' and tablename like 'warmth\\_link\\_moment%' and (not rowsecurity or has_table_privilege('authenticated', 'public.'||tablename, 'select'))`)).rows, [])
  await load(); assert.equal(await sees(a, at.friends), true); ok('內部函式與表格瀏覽器碰不到；重跑 migration 資料都在')
})

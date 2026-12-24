// 我的坑單：同步、匯入與整批復原、「只有自己」的作品在每一條路上都看不到、清單與連結、重合、數字、限制。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'
import { keyOf, keysOf } from '../../os/den/lib/key.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270321_warmth_link_library.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const one = async (sql, ...v) => (await db.query(sql, v)).rows[0]?.v
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); return (await y.call('respond', q.id, true)).room }
  const put = (p, items, ...more) => p.call('works_put', JSON.stringify([].concat(items)), ...more)
  const all = async (p) => { const out = new Map(); let since = 0, r; do { r = await p.call('works', since, since > 0); for (const w of r.works) if (w.gone) out.delete(w.id); else out.set(w.id, w); since = r.rev } while (r.more); return { map: out, rev: r.rev, shelf: r.shelf } }
  const block = (x, y, on = true) => db.query(on ? 'insert into warmth_link_blocks(user_id, blocked_id) values ($1, $2) on conflict do nothing' : 'delete from warmth_link_blocks where user_id = $1 and blocked_id = $2', [x.id, y.id])
  const card = (p, room, t, x) => p.call('send', room, 'card', '', JSON.stringify({ card: { t, id: x } }))
  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), s = await person('路人')
  const ab = await pal(a, b), ac = await pal(a, c)

  // ---------- 比對用的鍵：畫面和伺服器算出來一樣 ----------
  const from = /const FROM = '([^']+)'/.exec((await import('node:fs')).readFileSync(new URL('../../os/den/lib/key.mjs', import.meta.url), 'utf8'))[1]
  const names = ['進擊的巨人', '进击的巨人', '進撃の巨人', '葬送的芙莉蓮 第一季', 'SPY×FAMILY Season 2', 'ＳＰＹ×ＦＡＭＩＬＹ　S2', 'Café Désir', '呪術廻戦 第2期', '鬼滅の刃', '君の名は。', 'ヴァイオレット・エヴァーガーデン', '！！', 'PS5', '三體 第二部', 'Re:從零開始的異世界生活 3rd season', '①②③', 'ｶﾞﾝﾀﾞﾑ', '𠮷野家', '🎬沙丘：第二部', "Frieren: Beyond Journey's End", '《三體》', '〆切', '々', 'Ⅳ', '한국 드라마 시즌2', 'a'.repeat(300)]
  for (let i = 0; i < from.length; i += 40) names.push(from.slice(i, i + 40))
  const keys = await one('select jsonb_agg(public.warmth_link__title_key(x) order by i) v from unnest($1::text[]) with ordinality u(x, i)', names)
  names.forEach((n, i) => assert.equal(keyOf(n), keys[i], n))
  for (const [t, alt] of [['葬送的芙莉蓮', '葬送のフリーレン/Frieren / Sousou no Frieren'], ['Fate', 'Fate/stay night'], ['沙丘', 'Dune｜沙丘瀚戰'], ['無', '']]) assert.deepEqual(keysOf({ title: t, alt }), await one('select to_jsonb(public.warmth_link__title_keys($1, $2)) v', t, alt), t)
  assert.equal(keyOf('進擊的巨人'), keyOf('进击的巨人')); assert.equal(keyOf('進擊的巨人'), keyOf('進撃の巨人')); assert.equal(keyOf('SPY×FAMILY Season 2'), keyOf('ＳＰＹ×ＦＡＭＩＬＹ S2')); assert.notEqual(keyOf('芙莉蓮 第二季'), keyOf('芙莉蓮'))
  ok('繁簡、日文漢字、全形、標點、季數寫法不同，算出來是同一個鍵；網頁和資料庫逐字一致')

  // ---------- 存、改、同步 ----------
  const w1 = id(), w2 = id(), w3 = id()
  let r = await put(a, [{ id: w1, title: ' 葬送的芙莉蓮 ', alt: '葬送のフリーレン', kind: 'anime', state: 'doing', progress: 12, total: 28, tags: ['#奇幻', '奇幻', '公路'], roles: [{ name: '費倫' }, { id: w1, name: '修塔爾克' }, { name: '' }] },
    { id: w2, title: '沙丘：第二部', kind: 'film', state: 'done', rating: 9, finished: '2026-03-08' }, { id: w3, title: '百年孤寂', kind: 'novel', state: 'want', private: true }])
  assert.equal(r.works.length, 3); assert.equal(r.n, 3)
  const f1 = r.works.find((w) => w.id === w1); assert.equal(f1.title, '葬送的芙莉蓮'); assert.deepEqual(f1.tags, ['奇幻', '公路']); assert.deepEqual(f1.roles, [{ name: '費倫' }, { id: w1, name: '修塔爾克' }]); assert.equal(f1.rating, undefined)
  let got = await all(a); assert.equal(got.map.size, 3); assert.equal(got.map.get(w3).private, true)
  const at = got.rev; r = await put(a, { id: w1, progress: 13 }); assert.equal(r.works[0].progress, 13); assert.equal(r.works[0].total, 28, '沒有給的欄位不動')
  r = await a.call('works', at); assert.deepEqual(r.works.map((w) => w.id), [w1]); assert.equal(r.reset, false)
  r = await put(a, { id: w1, progress: 99, year: 'x', kind: '亂寫', rating: 11, started: '2026-02-30', finished: '去年', link: 'javascript:alert(1)' })
  assert.equal(r.works[0].progress, 28, '超過總集數停在最後一集'); assert.equal(r.works[0].kind, 'anime'); assert.equal(r.works[0].rating, undefined); assert.equal(r.works[0].started, '2026-02'); assert.equal(r.works[0].finished, undefined); assert.equal(r.works[0].link, undefined)
  r = await put(a, { id: w1, progress: 12.5, unit: 'hour', total: null, link: 'https://example.com/x', started: '2026' }); assert.equal(r.works[0].progress, 12.5); assert.equal(r.works[0].total, undefined); assert.equal(r.works[0].link, 'https://example.com/x'); assert.equal(r.works[0].started, '2026')
  await put(a, { id: w1, progress: 12, unit: 'ep', total: 28 })
  await fails(put(a, { id: id(), kind: 'anime' }), 'LINK_BAD'); await fails(put(a, { title: '沒有編號' }), 'LINK_BAD'); await fails(put(b, { id: w1, title: '搶走' }), 'LINK_BAD')
  await fails(put(a, Array.from({ length: 201 }, (_, i) => ({ id: id(), title: '第' + i }))), 'LINK_TOO_BIG'); await fails(a.call('works_put', '{}'), 'LINK_BAD')
  const img = 'data:image/png;base64,' + Buffer.from('cover').toString('base64'), m1 = id(), m2 = id(); await a.call('media_put', m1, img); await b.call('media_put', m2, img)
  assert.equal((await put(a, { id: w2, cover: m1 })).works[0].cover, m1); assert.equal((await put(a, { id: w1, cover: m2 })).works[0].cover, undefined, '別人的照片不能當封面'); assert.equal(await one('select count(*)::int v from warmth_link_media_uses where ref = $1', 'work:' + w2), 1)
  // 兩台裝置同時寫：rev 一個接一個，誰都不會漏掉
  const a2 = await session(a); await Promise.all(Array.from({ length: 12 }, (_, i) => put(i % 2 ? a2 : a, { id: id(), title: '同時寫 ' + i })))
  assert.equal(await one('select count(distinct rev)::int v from warmth_link_works where user_id = $1', a.id), 15); got = await all(a); assert.equal(got.map.size, 15)
  const extra = [...got.map.values()].filter((w) => w.title.startsWith('同時寫')).map((w) => w.id)
  // 刪掉、放回來、別台收到
  const before = got.rev; assert.equal((await a.call('work_drop', extra)).n, 12); r = await a.call('works', before); assert.equal(r.works.filter((w) => w.gone).length, 12)
  assert.equal((await put(a, { id: extra[0], progress: 5 })).works[0].gone, true, '別台已經刪掉的，不會因為晚到的一筆活過來')
  assert.equal((await a.call('work_drop', extra.slice(0, 2), true)).n, 2); assert.equal((await all(a)).map.size, 5); assert.equal((await b.call('work_drop', [w1])).n, 0, '別人的刪不掉'); await a.call('work_drop', extra.slice(0, 2))
  await db.query(`update warmth_link_works set gone_at = now() - interval '31 days' where gone_at is not null`); await put(a, { id: w1, say: '慢慢看' })
  assert.equal(await one('select count(*)::int v from warmth_link_works where gone_at is not null'), 0); r = await a.call('works', 2); assert.equal(r.reset, true, '太久沒開的裝置整份重拿'); assert.equal(r.works.length, 3)
  assert.equal((await a.call('works', 999999)).reset, true)
  ok('只改有給的欄位；寫錯的數字、日期、網址不會存進去；刪除會同步、三十天內放得回來；兩台同時寫不會漏')

  // ---------- 匯入：重送、同名、整批復原 ----------
  const bat = id(), n1 = id(), n2 = id(), n3 = id(), rows = [{ id: n1, title: '孤獨搖滾', kind: 'anime', state: 'done', total: 12, finished: '2024-05' }, { id: n2, title: '沙丘 第二部', kind: 'film', state: 'done' }, { id: n3, title: '我推的孩子', kind: 'manga', state: 'doing', progress: 123, unit: 'ch' }, { id: w1, progress: 20, rating: 10 }]
  r = await put(a, rows, bat, '貼上的文字'); assert.equal(r.n, 5); assert.deepEqual(r.same, [{ id: n2, as: w2 }], '同名同類的不再加一部'); assert.equal(r.works.find((w) => w.id === n1).progress, 12)
  r = await put(a, rows, bat, '貼上的文字'); assert.equal(r.n, 5, '重送一次還是一樣'); r = await put(a, rows.map((x) => (x.id === w1 ? x : { ...x, id: id() })), id()); assert.equal(r.n, 5, '同一份檔案再匯一次，沒有新的'); assert.equal(r.same.length, 3)
  r = await put(a, { id: id(), title: '沙丘 第二部', kind: 'film', dup: true }, bat); assert.equal(r.n, 6, '本人要多加一部就加')
  assert.deepEqual((await a.call('work_batches')).batches.map((x) => [x.source, x.n, x.back]), [['貼上的文字', 3, 1]]); assert.deepEqual((await b.call('work_batches')).batches, [])
  await fails(put(b, { id: id(), title: '別人的批次' }, bat), 'LINK_BAD'); await fails(b.call('works_undo', bat), 'LINK_NOT_FOUND')
  r = await a.call('works_undo', bat); assert.deepEqual([r.gone, r.back], [3, 1]); got = await all(a); assert.equal(got.map.size, 3); assert.equal(got.map.get(w1).progress, 12); assert.equal(got.map.get(w1).rating, undefined); await fails(a.call('works_undo', bat), 'LINK_NOT_FOUND')
  ok('匯入重送不會重複，同名的對到原本那一部；整批復原回到原來的樣子')

  // ---------- 誰看得到整份坑單 ----------
  const sees = (p) => p.call('library', a.id).then((x) => x.works.map((w) => w.title).sort(), (e) => e.message.split(':')[0]), open = ['沙丘：第二部', '葬送的芙莉蓮']
  assert.deepEqual(await sees(b), open); assert.equal(await sees(s), 'LINK_NOT_FOUND'); assert.equal(JSON.stringify(await b.call('library', a.id)).includes('百年孤寂'), false); assert.equal((await b.call('library', a.id)).works[0].private, undefined)
  await a.call('tag_save', null, '同好', 0).catch(() => {}); const set = (x) => a.call('library_set', JSON.stringify(x))
  await set({ who: 'me' }); assert.equal(await sees(b), 'LINK_NOT_FOUND'); await set({ who: 'tags', people: [b.id] }); assert.deepEqual(await sees(b), open); assert.equal(await sees(c), 'LINK_NOT_FOUND')
  await set({ who: 'except', people: [b.id] }); assert.equal(await sees(b), 'LINK_NOT_FOUND'); assert.deepEqual(await sees(c), open); await set({ who: 'all' }); assert.deepEqual(await sees(s), open)
  await db.query('create table if not exists public.warmth_caps (user_id uuid, caps jsonb)'); await db.query(`insert into public.warmth_caps values ($1, '{"minor":true}')`, [a.uid]); assert.equal(await sees(s), 'LINK_NOT_FOUND', '保護中的帳號，所有人只到好友'); assert.deepEqual(await sees(b), open); await db.query('delete from public.warmth_caps')
  await block(s, a); assert.equal(await sees(s), 'LINK_NOT_FOUND'); await block(s, a, false); await set({ who: 'friends' }); await fails(b.call('library', id()), 'LINK_NOT_FOUND')
  ok('整份坑單：好友、指定的人、除了誰、所有人、只有自己都照規則；保護中的帳號和封鎖另外擋')

  // ---------- 一部作品、日記 ----------
  const wb = id(), wb2 = id(), wc = id(); await put(b, [{ id: wb, title: '葬送のフリーレン', kind: 'manga', state: 'doing', progress: 130, unit: 'ch' }, { id: wb2, title: '沙丘第二部', kind: 'film', state: 'done', rating: 10, private: true }]); await put(c, { id: wc, title: 'Frieren', alt: '葬送的芙莉莲', kind: 'anime', state: 'done', total: 28 })
  r = await a.call('work', w1); assert.equal(r.mine, true); assert.deepEqual(r.friends.map((f) => [f.nickname, f.work.kind, f.work.progress]).sort(), [['Akira', 'anime', 28], ['藍瀨', 'manga', 130]]); assert.equal((await a.call('work', w2)).friends.length, 0, '對方設成只有自己的，不會出現在「朋友也有」')
  r = await b.call('work', w1); assert.equal(r.mine, false); assert.equal(r.owner.id, a.id); assert.equal(r.have.id, wb); await fails(b.call('work', w3), 'LINK_NOT_FOUND'); await fails(s.call('work', w1), 'LINK_NOT_FOUND'); await fails(b.call('work', id()), 'LINK_NOT_FOUND')
  await b.call('library_set', JSON.stringify({ who: 'me' })); assert.equal((await a.call('work', w1)).friends.length, 1); await b.call('library_set', JSON.stringify({ who: 'friends' }))
  const d1 = id(), d2 = id(); await a.call('work_note_put', w1, JSON.stringify({ id: d1, body: '第一集就哭了', n: 1, day: '2026-01-04' })); await a.call('work_note_put', w1, JSON.stringify({ id: d2, body: '原來是這樣', n: 9, spoiler: true, open: true }))
  assert.equal((await a.call('work', w1)).notes.length, 2); assert.deepEqual((await b.call('work', w1)).notes.map((n) => n.body), ['原來是這樣'], '日記預設只有自己'); assert.equal((await all(a)).map.get(w1).notes, 2)
  await a.call('work_note_put', w1, JSON.stringify({ id: d1, body: '改過', n: 1, day: '2026-01-04' })); assert.equal((await a.call('work', w1)).notes.length, 2); await fails(b.call('work_note_put', w1, JSON.stringify({ id: id(), body: '亂寫' })), 'LINK_NOT_FOUND'); await fails(b.call('work_note_put', wb, JSON.stringify({ id: d1, body: '搶' })), 'LINK_BAD')
  await fails(a.call('work_note_put', w1, JSON.stringify({ id: id(), body: ' ' })), 'LINK_BAD'); await fails(a.call('work_note_put', w1, JSON.stringify({ id: id(), body: 'x'.repeat(1001) })), 'LINK_TOO_BIG'); assert.equal((await b.call('work_note_drop', d1)).gone, false); assert.equal((await a.call('work_note_drop', d1)).gone, true)
  ok('朋友也在看：不同語言的名字、動畫和漫畫都對得起來；日記預設只有自己看得到')

  // ---------- 重合 ----------
  let o = await a.call('overlap', b.id), o2 = await b.call('overlap', a.id); assert.equal(o.ok, true); assert.equal(o.both, 1); assert.equal(o.doing, 1); assert.equal(o.mine, 2); assert.equal(o.theirs, 1); assert.deepEqual([o2.both, o2.mine, o2.theirs], [1, 1, 2]); assert.equal(o.works[0].theirs.progress, 130)
  await put(b, { id: wb2, private: false }); assert.equal((await a.call('overlap', b.id)).both, 2); await put(a, { id: w2, private: true }); o = await a.call('overlap', b.id); assert.equal(o.both, 1, '我藏起來的也不算：兩個人看到的數字一樣'); assert.equal((await b.call('overlap', a.id)).both, 1); await put(a, { id: w2, private: false })
  await put(a, { id: id(), title: '沙丘：第二部', kind: 'novel' }); assert.equal((await a.call('overlap', b.id)).both, 2, '同一個名字的小說和電影只算一個坑')
  await a.call('library_set', JSON.stringify({ who: 'me' })); assert.deepEqual([(await a.call('overlap', b.id)).ok, (await b.call('overlap', a.id)).both, (await b.call('overlap', a.id)).theirs], [false, 0, 0]); await set({ who: 'friends' }); assert.equal((await s.call('overlap', a.id)).ok, false); assert.equal((await a.call('overlap', null)).ok, false)
  ok('重合只算兩邊都看得到的，兩個人的數字一定一樣')

  // ---------- 清單 ----------
  const l1 = id(), i1 = id(), i2 = id(), i3 = id(), i4 = id(), save = (p, x, v) => p.call('list_save', x, JSON.stringify(v))
  await fails(save(a, id(), { intro: '沒有名字' }), 'LINK_BAD'); r = await save(a, l1, { title: '2026 必看', intro: '照順序看', style: 3, ink: 2, items: [{ id: i1, work: w1, line: '從這部開始' }, { id: i2, work: w3 }, { id: i3, title: '銀翼殺手', kind: 'film', year: 1982, line: '老片' }, { id: i4, work: w2 }] })
  assert.equal(r.n, 4); assert.equal(r.ver, 1); let l = await a.call('list', l1); assert.deepEqual(l.items.map((x) => x.title), ['葬送的芙莉蓮', '百年孤寂', '銀翼殺手', '沙丘：第二部']); assert.equal(l.items[1].hid, true)
  l = await b.call('list', l1); assert.deepEqual(l.items.map((x) => x.title), ['葬送的芙莉蓮', '銀翼殺手', '沙丘：第二部'], '只有自己的那部不在裡面'); assert.equal(l.list.n, 3); assert.equal(l.list.code, undefined); assert.equal(l.list.who, undefined); assert.equal(l.items[0].have.progress, 130); assert.equal(l.items[0].theirs.progress, 12); assert.equal(JSON.stringify(l).includes('百年孤寂'), false)
  assert.equal(JSON.stringify(await b.call('lists', a.id)).includes('百年孤寂'), false); assert.equal((await b.call('lists', a.id)).lists[0].n, 3); await fails(s.call('list', l1), 'LINK_NOT_FOUND'); assert.deepEqual((await s.call('lists', a.id)).lists, [])
  await save(a, l1, { ver: 1, items: [{ id: i4, work: w2, line: '先看這部' }, { id: i1, work: w1 }, { id: i2, work: w3 }] }); l = await a.call('list', l1); assert.deepEqual(l.items.map((x) => [x.id, x.line]), [[i4, '先看這部'], [i1, undefined], [i2, undefined]]); assert.equal(l.list.ver, 2); assert.equal(l.list.intro, '照順序看')
  await fails(save(a, l1, { ver: 1, title: '舊的' }), 'LINK_STALE'); await fails(save(b, l1, { title: '搶走' }), 'LINK_NOT_FOUND'); const lb = id(); await save(b, lb, { title: '藍瀨的' }); await fails(save(b, lb, { items: [{ id: i1, title: '別張清單的項目' }] }), 'LINK_BAD')
  await fails(save(a, id(), { title: '小學生裸照' }), 'LINK_SAFETY'); await fails(save(a, id(), { title: 'x', items: Array.from({ length: 301 }, () => ({ id: id(), title: 'y' })) }), 'LINK_LIMIT')
  // 刪掉「只有自己」的作品以後，清單裡那一項還是只有自己看得到
  await a.call('work_drop', [w3]); assert.equal((await b.call('list', l1)).items.length, 2); assert.equal((await a.call('list', l1)).items.find((x) => x.id === i2).title, '百年孤寂'); await db.query('delete from warmth_link_works where id = $1', [w3]); assert.equal((await b.call('list', l1)).items.length, 2); assert.equal((await b.call('lists', a.id)).lists[0].n, 2)
  assert.deepEqual([(await a.call('list_add', l1, [w1, wb, n1])).n, (await a.call('list_add', l1, [extra[0]])).n], [0, 0], '重複的、別人的、刪掉的不會加'); const w5 = id(); await put(a, { id: w5, title: '迷宮飯', kind: 'manga', state: 'done' }); assert.equal((await a.call('list_add', l1, [w5])).n, 1); await fails(b.call('list_add', l1, [wb]), 'LINK_NOT_FOUND')
  // 連結
  const { code } = await a.call('list_link', l1, true); assert.match(code, /^[2-9A-HJ-NP-Z]{10}$/); assert.equal((await a.call('list_link', l1, true)).code, code); assert.equal((await s.call('list', null, code.toLowerCase())).items.length, 3); await fails(s.call('list', l1), 'LINK_NOT_FOUND'); await fails(s.call('list_like', l1, true), 'LINK_NOT_FOUND'); assert.equal((await s.call('list_like', l1, true, code)).likes, 1); assert.equal((await b.call('list_like', l1, true)).likes, 2)
  await fails(a.call('list_like', l1, true), 'LINK_BAD'); await db.query(`insert into public.warmth_caps values ($1, '{"minor":true}')`, [a.uid]); await fails(s.call('list', null, code), 'LINK_NOT_FOUND'); assert.equal((await b.call('list', null, code)).list.id, l1); await db.query('delete from public.warmth_caps')
  // 收成自己的
  const cp = id(); r = await b.call('list_copy', l1, null, cp); assert.equal(r.id, cp); assert.equal(r.who, 'me'); assert.equal((await b.call('list_copy', l1, null, cp)).id, cp, '重按一次還是同一張'); l = await b.call('list', cp); assert.equal(l.from.name, '小安'); assert.deepEqual(l.items.map((x) => [x.title, x.work ?? null]), [['沙丘：第二部', wb2], ['葬送的芙莉蓮', wb], ['迷宮飯', null]].map(([t, w]) => [t === '沙丘：第二部' ? '沙丘第二部' : t === '葬送的芙莉蓮' ? '葬送のフリーレン' : t, w]))
  await block(s, a); await fails(s.call('list', null, code), 'LINK_NOT_FOUND'); assert.equal((await a.call('list', l1)).list.likes, 1, '封鎖之後讚也不算'); await block(s, a, false); await a.call('list_link', l1, false); await fails(s.call('list', null, code), 'LINK_NOT_FOUND')
  // 檢舉
  assert.deepEqual(await one('select public.warmth_link__evidence_list($1, $2) v', b.id, l1).then((x) => [x.target, x.evidence.title, JSON.stringify(x).includes('百年孤寂')]), [a.id, '2026 必看', false]); await fails(one('select public.warmth_link__evidence_list($1, $2) v', s.id, l1), 'LINK_NOT_FOUND')
  await one('select public.warmth_link__hide_list($1) v', l1); await fails(b.call('list', l1), 'LINK_NOT_FOUND'); assert.equal((await a.call('list', l1)).list.hidden, true); await db.query('update warmth_link_lists set hidden_at = null')
  await a.call('list_drop', l1); await fails(b.call('list', l1), 'LINK_NOT_FOUND'); await a.call('list_drop', l1, true); assert.equal((await b.call('list', l1)).list.id, l1); await fails(b.call('list_drop', l1), 'LINK_NOT_FOUND')
  ok('清單：順序、一句話、別台改過會提醒；連結可以開關；收成自己的會連到自己的作品；檢舉後收起來')

  // ---------- 卡片：親手傳進聊天室的，那裡的人打得開 ----------
  await set({ who: 'me' }); await fails(b.call('work', w1), 'LINK_NOT_FOUND'); let m = await card(a, ab, 'work', w1); assert.equal(m.meta.card.title, '葬送的芙莉蓮'); assert.equal(m.meta.card.sub, '動畫，到第 12 集'); assert.equal((await b.call('work', w1)).work.id, w1); await fails(c.call('work', w1), 'LINK_NOT_FOUND')
  await put(a, { id: w5, private: true }); await fails(card(a, ab, 'work', w5), 'LINK_FORBIDDEN'); await put(a, { id: w1, private: true }); await fails(b.call('work', w1), 'LINK_NOT_FOUND'); await put(a, { id: w1, private: false }); await fails(card(b, ab, 'work', w5), 'LINK_NOT_FOUND')
  await save(a, l1, { who: 'me' }); await fails(b.call('list', l1), 'LINK_NOT_FOUND'); m = await card(a, ab, 'list', l1); assert.equal(m.meta.card.sub, '小安 的清單，2 部'); assert.equal((await b.call('list', l1)).items.length, 2); await fails(c.call('list', l1), 'LINK_NOT_FOUND'); await fails(card(b, ab, 'list', l1), 'LINK_FORBIDDEN'); await fails(one('select public.warmth_link__card_list($1, null, $2) v', a.id, JSON.stringify({ id: l1 })), 'LINK_FORBIDDEN')
  m = await card(b, ab, 'work', w1); assert.equal(m.meta.card.sub, '動畫', '轉傳別人的作品不會說出他看到哪裡'); await block(b, a); await fails(b.call('work', w1), 'LINK_NOT_FOUND'); await fails(b.call('list', l1), 'LINK_NOT_FOUND'); await block(b, a, false); await set({ who: 'friends' }); await save(a, l1, { who: 'friends' })
  ok('卡片：本人傳進聊天室就等於給那裡的人看，只有自己的傳不出去，轉傳不洩漏進度')

  // ---------- 主頁、興趣檔案、年度數字 ----------
  r = await c.call('library_home', a.id); assert.equal(r.doing[0].title, '葬送的芙莉蓮'); assert.equal(r.list.id, l1); assert.equal(r.n, 3); assert.equal(JSON.stringify(r).includes('迷宮飯'), false); assert.equal((await a.call('library_home')).n, 4); assert.equal(await s.call('library_home', a.id), null)
  assert.deepEqual(r.recent, []); assert.equal(await s.call('library_home'), null); const only = id(); await put(s, { id: only, title: '海街日記', kind: 'film', state: 'done' }); r = await s.call('library_home'); assert.deepEqual([r.doing.length, r.recent[0].title, r.n], [0, '海街日記', 1], '手上沒有在看的就給最近看完的'); await s.call('work_drop', [only])
  await put(a, [{ id: id(), title: '灌籃高手', kind: 'manga', state: 'done', unit: 'ch', progress: 276, total: 276, rating: 10, started: '2009', finished: '2010-08', creator: '井上雄彥', tags: ['熱血'], again: 3, year: 1990 }, { id: id(), title: '浪客行', kind: 'manga', state: 'hold', unit: 'ch', progress: 327, creator: '井上雄彥', tags: ['劍', '熱血'] }])
  r = await a.call('archive'); assert.equal(r.mine, true); assert.equal(r.hidden, 1); assert.equal(JSON.stringify(r.stats).includes('迷宮飯'), false); assert.deepEqual([r.stats.first.title, r.stats.again[0].again, r.stats.long.title, r.stats.creators[0].t, r.stats.creators[0].n, r.stats.tags[0].t, r.stats.best[0].title, r.stats.left[0].title], ['灌籃高手', 3, '浪客行', '井上雄彥', 2, '熱血', '灌籃高手', '浪客行']); assert.deepEqual(r.stats.years.map((y) => [y.y, y.n]), [[2010, 1], [2026, 1]]); assert.equal(r.stats.stars.length, 10); assert.equal(r.stats.amount.ch, 276 * 4 + 327)
  assert.equal((await c.call('library', a.id)).archive, false, '還沒打開的檔案，書架上不能有入口');
  await fails(c.call('archive', a.id), 'LINK_NOT_FOUND'); await set({ archive: { who: 'friends', title: '小安的興趣檔案', line: '看得慢，記得久。', off: ['tags', 'BAD'] } }); assert.equal((await c.call('library', a.id)).archive, true); r = await c.call('archive', a.id); assert.equal(r.set.title, '小安的興趣檔案'); assert.deepEqual(r.set.off, ['tags']); assert.equal(r.set.who, undefined); assert.equal(r.hidden, null); assert.equal(JSON.stringify(r).includes('迷宮飯'), false); await fails(s.call('archive', a.id), 'LINK_NOT_FOUND')
  r = await a.call('library_mine', 2026); assert.equal(r.done, 1); assert.equal(r.months[2], 1); assert.equal(r.best[0].title, '沙丘：第二部'); assert.deepEqual(r.years.map((y) => y.year), [2026, 2010]); assert.equal(r.notes, 1); assert.equal((await a.call('library_mine')).year, undefined); const empty = await s.call('library_mine', 2026); assert.equal(empty.done, 0); assert.equal(empty.months.length, 12); assert.equal((await s.call('archive')).stats.n, 0)
  ok('主頁、興趣檔案、年度數字都不含「只有自己」的；檔案要本人打開才給別人看')

  // ---------- 限制、刪帳號 ----------
  await db.query(`insert into warmth_link_works(id, user_id, rev, title, keys, kind) select gen_random_uuid(), $1, 100 + g, '第 ' || g || ' 部', array['第' || g], 'novel' from generate_series(1, 2999) g`, [s.id]); await db.query('insert into warmth_link_libraries(user_id, rev) values ($1, 5000) on conflict (user_id) do update set rev = 5000', [s.id])
  got = await all(s); assert.equal(got.map.size, 2999); assert.equal(got.rev, 5000); r = await s.call('works'); assert.equal(r.works.length, 500); assert.equal(r.more, true); r = await put(s, { id: id(), title: '第三千部' }); assert.equal(r.n, 3000); await fails(put(s, { id: id(), title: '再多一部' }), 'LINK_LIMIT')
  let seen = 0, next; await s.call('library_set', JSON.stringify({ who: 'all' })); do { r = await a.call('library', s.id, next); seen += r.works.length; next = r.next } while (next); assert.equal(seen, 3000)
  const t = Date.now(); await put(c, Array.from({ length: 200 }, (_, i) => ({ id: id(), title: '葬送的芙莉蓮 番外篇 ' + i, alt: '葬送のフリーレン 番外 ' + i, kind: 'manga', state: 'done' })), id(), '測試'); const ms = Date.now() - t; assert.ok(ms < 6000, '一次加 200 部花了 ' + ms + ' 毫秒')
  await db.query('delete from auth.users where id = $1', [a.uid]); assert.equal(await one('select count(*)::int v from warmth_link_works where user_id = $1', a.id), 0); assert.equal((await b.call('list', cp)).items.length, 3); assert.equal((await b.call('list', cp)).from, null)
  await a.c?.end?.(); ok('三千部的上限、分頁拿得完；一次兩百部很快（' + ms + ' 毫秒）；帳號刪掉，坑單跟著刪，別人收走的那份還在')
})

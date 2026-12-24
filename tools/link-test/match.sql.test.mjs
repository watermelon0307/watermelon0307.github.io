// 同好匹配：自願、雙方都開才看得到、關掉立刻消失、封鎖、未成年、抽取上限、不漏帳號；相似度不給假數字。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase('20270502_warmth_link_match.sql', async ({ db, person, session, load }) => {
  await load(); await load()
  const fails = (p, code) => assert.rejects(p, (e) => (e.message.startsWith(code) ? true : assert.fail(`${code} ← ${e.message}`)))
  const now = Date.now(), stamps = (v, at) => Object.fromEntries(Object.keys(v).map((k) => [k, at]))
  // 一個人＋一份坑單
  const shelf = async (who, rows) => {
    const list = id(), lv = { title: '坑單' }
    const items = rows.map(([title, state = 'done', topic = '懸疑', cat = 'anime', more = {}]) => { const v = { title, state, topic, cat, ...more }; return { id: id(), list, key: 't:' + title + '@' + cat, kt: now - 9000, v, t: { ...stamps(v, now - 9000), list: now - 9000 } } })
    await who.call('den_push', JSON.stringify([{ id: list, kind: 'anime', v: lv, t: stamps(lv, now - 9000) }]), JSON.stringify(items))
    return list
  }
  const join = (who, seat) => who.call('match_set', JSON.stringify({ kinds: ['anime'], ...seat }), true)
  const pal = async (x, y) => { await x.call('request', y.code, ''); const q = (await y.call('requests')).incoming.find((r) => r.from.id === x.id); await y.call('respond', q.id, true) }
  const minor = async (who, on = true) => { await db.query('create table if not exists public.warmth_caps(user_id uuid primary key, caps jsonb)'); await db.query(`insert into public.warmth_caps values ($1,$2) on conflict (user_id) do update set caps = excluded.caps`, [who.uid, JSON.stringify({ minor: on })]) }
  const has = (r, title) => r.deck.find((d) => d.lines.anime === title)
  const TEN = ['冰菓', '魔法少女小圓', '孤獨搖滾', '葬送的芙莉蓮', '陽炎眩亂', '怪物', '迷宮飯', '鋼之鍊金術師', '蟲師', '來自深淵']

  const a = await person('小安'), b = await person('藍瀨'), c = await person('Akira'), f = await person('好朋友')
  const la = await shelf(a, [...TEN.map((t) => [t]), ['沒確認的', 'wait'], ['棄了的', 'drop'], ['不給看的', 'done', '懸疑', 'anime', { hide: true }]])
  const lb = await shelf(b, [...TEN.slice(0, 6).map((t) => [t]), ['別人沒有的', 'done'], ['不給看的', 'done', '懸疑', 'anime', { hide: true }]]), lf = await shelf(f, TEN.map((t) => [t]))
  await pal(a, f)

  // ---------- 預設關閉、雙方自願 ----------
  let r = await a.call('match'); assert.equal(r.on, false); assert.equal(r.was, false); assert.deepEqual(r.deck, [])
  await fails(a.call('match_draw'), 'LINK_FORBIDDEN'); await fails(a.call('match_set', '{}', true), 'LINK_BAD')
  await join(a, { lists: [la], lines: { anime: '我是小安那張' }, game: ['rpg', 'phone', 'story', 'coop'], talk: { reply: 'slow', way: 'text', time: 'late', spoil: 'warn' } })
  r = await a.call('match_draw'); assert.deepEqual(r.deck, [], '沒有別人參加就是空的'); assert.equal(r.left, 5)
  await b.call('match_set', JSON.stringify({ kinds: ['anime'], lists: [lb], lines: { anime: '等一個懂的人' } }), null)
  assert.deepEqual((await a.call('match_draw')).deck, [], '只存了設定、沒有按加入，還是看不到')
  await join(f, { lists: [lf], lines: { anime: '已經是好友' } }); await join(c, { lines: { anime: '只選了搭子' } })
  await join(b, {}); r = await a.call('match_draw')
  assert.equal(r.deck.length, 2, '好友不會出現'); assert.equal(r.left, 3); const card = has(r, '等一個懂的人'); assert.ok(card)
  ok('預設沒有參加；雙方都加入才抽得到；好友不會出現')

  // ---------- 不漏帳號、不給假數字 ----------
  const text = JSON.stringify(r); for (const x of [b, c, f]) for (const k of ['id', 'handle', 'uid', 'code', 'nickname']) assert.ok(!text.includes(String(x[k])), k + ' 不能出去')
  assert.ok(!text.includes('別人沒有的') && !text.includes('不給看的')); assert.deepEqual(Object.keys(card).sort(), ['kinds', 'lines', 'score', 'token'])
  assert.equal(card.score.same_n, 6); assert.ok(card.score.works > 50 && card.score.works < 100); assert.equal(card.score.game, null); assert.equal(card.score.talk, null); assert.ok(card.score.all > 0)
  const thin = has(r, '只選了搭子').score; assert.deepEqual([thin.all, thin.works, thin.types, thin.game, thin.talk], [null, null, null, null, null], '資料不夠就是 null')
  // 本人打開的才給
  await b.call('match_set', JSON.stringify({ show: ['nick', 'game', 'talk', 'handle', 'topics'], game: ['rpg', 'phone', 'solo', '亂寫'], talk: { reply: 'free', way: 'any', time: 'late', spoil: 'ok', x: 'y' } }))
  let k = has(await a.call('match'), '等一個懂的人'); assert.equal(k.nick, '藍瀨'); assert.deepEqual(k.game, ['rpg', 'phone', 'solo']); assert.deepEqual(k.topics, ['懸疑']); assert.ok(!('avatar' in k) && !('sign' in k) && !JSON.stringify(k).includes(b.handle))
  assert.equal(k.score.game, 57); assert.equal(k.score.talk, 75)
  await b.call('match_set', JSON.stringify({ show: [] }))
  // 冷門的共同作品比熱門的有分量
  const w = async (n, m) => (await db.query('select public.warmth_link__match_w($1,$2) v', [n, m])).rows[0].v; assert.ok(await w(1000, 3) > 2 * await w(1000, 600))
  for (const bad of ['加我 line: abc123', '0912 345 678 找我', 'me@mail.com', 'https://x.y', 'IG：haru', '看abc.com看看', '０９１２３４５６７８']) await fails(b.call('match_set', JSON.stringify({ lines: { anime: bad } })), 'LINK_SAFETY')
  // 地區、社交帳號：預設沒有，自己填了才公開；門牌、路名、電話、Email、網址不收；清空就沒有
  const own = (x) => b.call('match_set', JSON.stringify({ lines: { anime: '等一個懂的人', ...x } })); await own({ area: ' 高雄路竹區 ', link: 'IG haru_draws', 亂寫: 'x' })
  k = has(await a.call('match'), '等一個懂的人'); assert.deepEqual([k.area, k.link, Object.keys(k.lines)], ['高雄路竹區', 'IG haru_draws', ['anime']]); assert.equal((await b.call('match')).me.area, '高雄路竹區')
  for (const bad of ['忠孝東路', '中正路三段', '民生街十二號', '民生里5鄰', '台北１０１', '大安區六樓']) await fails(own({ area: bad }), 'LINK_SAFETY'); for (const bad of ['0912345678', 'LINE ０９１２３４５６７８', 'me@mail.com', 'https://x.y', 'www.x.y']) await fails(own({ link: bad }), 'LINK_SAFETY')
  assert.equal(has(await a.call('match'), '等一個懂的人').area, '高雄路竹區', '沒存成功的不能動到原來的'); await own({}); k = has(await a.call('match'), '等一個懂的人'); assert.ok(!('area' in k) && !('link' in k))
  ok('只有代號、共同作品與本人打開的欄位；資料不夠是空的；自介不收聯絡方式；地區與社交帳號自己填了才有')

  // ---------- 關掉立刻消失 ----------
  await b.call('match_leave'); assert.equal(has(await a.call('match'), '等一個懂的人'), undefined); await fails(a.call('match_ask', card.token, '你好'), 'LINK_GONE'); assert.deepEqual((await b.call('match')).deck, [])
  await join(b, {}); assert.ok(has(await a.call('match'), '等一個懂的人')); await minor(b); assert.equal(has(await a.call('match'), '等一個懂的人'), undefined, '變成受保護帳號也馬上消失')
  assert.equal((await b.call('match')).minor, true); await fails(b.call('match_set', '{"kinds":["anime"]}', true), 'LINK_PROTECTED'); await fails(b.call('match_draw'), 'LINK_PROTECTED'); await minor(b, false)
  await db.query('insert into public.warmth_link_blocks(user_id, blocked_id) values ($1,$2)', [b.id, a.id]); assert.equal(has(await a.call('match'), '等一個懂的人'), undefined, '被封鎖也看不到'); await fails(a.call('match_ask', card.token, '你好'), 'LINK_GONE')
  await db.query('delete from public.warmth_link_blocks'); await db.query(`update public.warmth_link_match_seats set seen_at = now() - interval '61 days' where p = $1`, [b.id]); assert.equal(has(await a.call('match'), '等一個懂的人'), undefined); await b.call('match')
  // 坑單改了、刪了：別人看到的馬上跟著變
  await b.call('den_push', JSON.stringify([{ id: lb, kind: 'anime', v: { gone: true }, t: { gone: Date.now() } }]), '[]'); k = has(await a.call('match'), '等一個懂的人'); assert.equal(k.score.same_n, 0); assert.equal(k.score.works, null)
  ok('離開、受保護、封鎖、太久沒開、坑單刪掉：都是馬上反映')

  // ---------- 送申請 ----------
  await b.call('ask', '最喜歡的角色？', '小圓'); await fails(a.call('match_ask', card.token, '  '), 'LINK_BAD')
  await fails(c.call('match_ask', card.token, '用別人的代號'), 'LINK_GONE'); await fails(c.call('match_act', card.token, 'block'), 'LINK_GONE')
  assert.equal((await a.call('match_ask', card.token, '我也喜歡冰菓')).state, 'ask'); assert.equal((await a.call('match_ask', card.token, '我也喜歡冰菓', '小圓')).state, 'pending_out')
  const sent = (await a.call('requests')).outgoing[0]; assert.equal(sent.to.nickname, '動漫搭子'); for (const x of ['id', 'handle', 'nickname']) assert.ok(!JSON.stringify(sent).includes(b[x]), '申請人拿不到 ' + x)
  const got = (await b.call('requests')).incoming[0]; assert.equal(got.from.nickname, '小安'); assert.equal(got.source.by, 'match'); assert.equal(got.note, '我也喜歡冰菓')
  assert.equal(has(await a.call('match'), '等一個懂的人'), undefined); await b.call('respond', got.id, false); assert.equal((await a.call('requests')).outgoing[0].to.nickname, '動漫搭子', '婉拒不告訴申請的人')
  // 接受之後就是一般好友
  const d = await person('小夏'); await join(d, { lines: { anime: '小夏' } }); const tok = has(await a.call('match_draw'), '小夏').token
  await a.call('match_ask', tok, '嗨'); const q = (await d.call('requests')).incoming[0]; await d.call('respond', q.id, true); assert.equal((await a.call('requests')).outgoing.find((x) => x.status === 'accepted').to.nickname, '小夏')
  ok('走一般好友申請；對方接受之前，申請人這邊沒有帳號')
  // 送了之後，就算同一個群裡看得到這個人的名片，也看不出匹配到的就是他；照一般的路再申請，是另外一筆，接受其中一筆兩筆都結束
  const host = await person('開群的人'), near = await person('同群的人'); await pal(host, a); await pal(host, near); const hall = (await host.call('group_create', '讀書會', [a.id, near.id])).room
  const face = async () => (await a.call('lookup', 'member', near.id + ':' + hall)).person.state, open = async () => (await a.call('requests')).outgoing.filter((x) => x.status === 'pending' && x.note.startsWith('同群')).map((x) => x.to.nickname).sort()
  await join(near, { lines: { anime: '同群的那位' } }); await a.call('match_ask', has(await a.call('match_draw'), '同群的那位').token, '同群一'); assert.equal(await face(), 'none', '名片上看不出來')
  assert.equal((await a.call('apply', near.id, '同群二')).state, 'pending_out'); assert.equal(await face(), 'pending_out'); assert.deepEqual(await open(), ['動漫搭子', '同群的人'].sort())
  const two = (await near.call('requests')).incoming.filter((x) => x.from.id === a.id); assert.deepEqual(two.map((x) => x.source.by).sort(), ['match', 'member']); await near.call('respond', two[0].id, true); assert.equal(await face(), 'friend'); assert.deepEqual(await open(), []); assert.equal((await near.call('requests')).incoming.length, 0)
  ok('從名片、群聊看不出匹配到的是誰')

  // ---------- 略過、不再看到、封鎖、檢舉 ----------
  const crowd = []; for (let i = 0; i < 9; i++) { const p = await person('路人' + i); await join(p, { kinds: ['trpg'], lines: { trpg: '第' + i } }); crowd.push(p) }
  const e = await person('Emi'); await join(e, { kinds: ['trpg'], lines: { trpg: 'Emi 那張' } }); r = await e.call('match_draw'); assert.equal(r.deck.length, 5); assert.equal(r.left, 0)
  assert.equal((await e.call('match_draw')).deck.length, 5, '一天最多五位'); await e.call('match_leave', true); await join(e, { kinds: ['trpg'], lines: { trpg: 'Emi 那張' } }); assert.equal((await e.call('match_draw')).left, 0, '退出重來也不能多抽')
  r = await e.call('match_act', r.deck[0].token, 'pass'); assert.equal(r.deck.length, 4); await fails(e.call('match_act', r.deck[0].token, '亂來'), 'LINK_BAD')
  const [n1, n2, n3] = r.deck; r = await e.call('match_act', n1.token, 'never'); assert.equal(r.deck.length, 3)
  const other = crowd.find((p) => p.nickname === '路人' + n1.lines.trpg.slice(1)); assert.equal((await db.query('select public.warmth_link__match_ok($1,$2) v', [other.id, e.id])).rows[0].v, false, '彼此都看不到')
  r = await e.call('match_act', n2.token, 'block'); assert.equal(r.deck.length, 2); const bl = (await e.call('blocks')).blocks[0]; assert.equal(bl.nickname, '跑團搭子'); assert.equal(bl.avatar, null)
  const hid = crowd.find((p) => p.nickname === '路人' + n2.lines.trpg.slice(1)); assert.ok(!JSON.stringify(await e.call('blocks')).includes(hid.id), '封鎖名單不能帶出還不認識的人的帳號編號（拿著它就查得到公開坑單上的暱稱）')
  assert.equal((await e.call('unblock', bl.id)).unblocked, true); assert.equal((await e.call('blocks')).blocks.length, 0); assert.equal((await db.query('select public.warmth_link__match_ok($1,$2) v', [e.id, hid.id])).rows[0].v, false, '解除封鎖之後也不會再出現')
  r = await e.call('match_report', n3.token, '騷擾', ''); assert.equal(r.deck.length, 1)
  const bad = crowd.find((p) => p.nickname === '路人' + n3.lines.trpg.slice(1)); assert.equal((await bad.call('match')).hidden, false)
  for (const x of [await person('檢舉甲'), await person('檢舉乙')]) { await join(x, { kinds: ['trpg'] }); await db.query('insert into public.warmth_link_match_deals(mine, who) values ($1,$2)', [x.id, bad.id]); const t = (await x.call('match')).deck.find((y) => y.lines.trpg === n3.lines.trpg).token; await x.call('match_report', t, '騷擾', '') }
  r = await bad.call('match'); assert.equal(r.hidden, true); assert.deepEqual(r.deck, []); await bad.call('match_leave', true); await join(bad, { kinds: ['trpg'] }); assert.equal((await bad.call('match')).hidden, true, '退出重來洗不掉'); await fails(bad.call('match_draw'), 'LINK_FORBIDDEN')
  ok('一天五位、退出重來不能多抽；略過、不再看到、封鎖、三人檢舉先藏起來')

  // ---------- 碰不到內部、匯出、大量資料 ----------
  const s = await session(a); for (const sql of ['select * from public.warmth_link_match_seats', 'select * from public.warmth_link_match_deals', `select public.warmth_link__match_score('${a.id}','${b.id}')`, `select public.warmth_link__match_face('${b.id}')`, `select public.warmth_link__export_match('${b.id}')`]) await assert.rejects(s.c.query(sql), /permission denied/)
  const out = (await db.query('select public.warmth_link__export_match($1) v', [a.id])).rows[0].v; assert.equal(out.seat.lines.anime, '我是小安那張'); assert.ok(!JSON.stringify(out).includes(b.id))
  const big = (i) => Array.from({ length: 400 }, (_, j) => ['作品' + ((i * 97 + j * 7) % 900), 'done', ['懸疑', '日常', '戀愛', '科幻'][(i + j) % 4]])
  const x = await person('大戶'); const lx = await shelf(x, big(0)); await join(x, { lists: [lx] }); assert.equal((await x.call('match')).seat.n, 300, '每人最多 300 部參加計算')
  for (let i = 1; i <= 4; i++) { const p = await person('多' + i); await join(p, { lists: [await shelf(p, big(i))], lines: { anime: '多' + i } }) }
  await db.query(`insert into public.warmth_link_match_works(p, k, s) select s.p, 't:作品' || g, 1 from public.warmth_link_match_seats s, generate_series(1, 250) g on conflict do nothing`)
  const t0 = performance.now(); r = await x.call('match_draw'); const ms = performance.now() - t0; assert.equal(r.deck.length, 5); assert.ok(ms < 8000, '抽一次 ' + Math.round(ms) + 'ms，超過正式環境一個請求的上限')   // 只擋真的做不完的。有沒有重複算，space-abuse.sql.test.mjs 用次數檢查，不看機器快慢
  await db.query('delete from auth.users where id = $1', [b.uid]).catch(() => {}); await db.query('delete from public.warmth_link_profiles where id = $1', [b.id]); assert.equal((await db.query('select count(*)::int n from public.warmth_link_match_deals where who = $1 or mine = $1', [b.id])).rows[0].n, 0)
  // 成績卡：只認得十個小遊戲
  const room = (await a.call('rooms')).rooms.find((y) => y.kind === 'direct').id, meta = (card) => JSON.stringify({ card })
  const m = await a.call('send', room, 'card', '', meta({ t: 'arcade', g: 'years', score: '14', unit: '部', note: '一次都沒放錯' }), id()); assert.ok(JSON.stringify(m).includes('[小遊戲] 年代挑戰 14部')); await fails(a.call('send', room, 'card', '', meta({ t: 'arcade', g: 'x' }), id()), 'LINK_BAD')
  ok(`內部碰不到、匯出只有自己的、400 部的抽一次 ${Math.round(ms)}ms、註銷清乾淨、成績卡`)
})
